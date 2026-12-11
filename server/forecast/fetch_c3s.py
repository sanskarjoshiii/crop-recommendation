"""
Monthly job: download the Copernicus (C3S) multi-system seasonal rainfall forecast for
India and write it where the API reads it (server/.cache/c3s-forecast.json).

WHAT IT DOWNLOADS
  Dataset   seasonal-postprocessed-single-levels  (CDS)
  Variable  total_precipitation_anomalous_rate_of_accumulation, product_type monthly_mean
            -> each ensemble member's monthly rain ANOMALY against that system's own
               1993-2016 hindcast climate, so model bias is already removed.
  Area      India, 1 degree grid; lead months 1-6 from the latest start date.

WHAT IT WRITES
  Per grid cell, per month, per member: the anomaly in mm. The API adds the farm's ERA5
  monthly normal to each anomaly, so a forecast reads "normal + this year's departure".
  Every system counts equally: at most MEMBERS_PER_SYSTEM members are kept from each,
  the same members in every month.

SETUP (once)
  1. Make a CDS account, accept the licence of "Seasonal forecast anomalies on single
     levels" on the dataset page, and put your personal access token in the .env file:
         CDS_API_KEY=<your token>
  2. py -3 -m venv forecast/.venv
     forecast/.venv/Scripts/pip install -r forecast/requirements.txt      (Windows)
     forecast/.venv/bin/pip install -r forecast/requirements.txt          (Linux/macOS)

RUN (monthly, after C3S publishes on the 13th)
  npm run forecast                     download the latest forecast and write the cache
  npm run forecast -- --from-files a.nc b.nc   rebuild the cache from files already downloaded

The API keeps working without this file: it then falls back to ECMWF SEAS5 via Open-Meteo.
"""
from __future__ import annotations

import argparse
import calendar
import datetime as dt
import json
import os
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SERVER = HERE.parent
OUT_FILE = SERVER / ".cache" / "c3s-forecast.json"
DOWNLOADS = SERVER / ".cache" / "c3s-downloads"

DATASET = "seasonal-postprocessed-single-levels"
VARIABLE = "total_precipitation_anomalous_rate_of_accumulation"
AREA = [38, 68, 6, 98]  # N, W, S, E - all of India
LEADS = [1, 2, 3, 4, 5, 6]
MEMBERS_PER_SYSTEM = 20
PUBLISH_DAY = 13  # C3S releases each month's forecasts on the 13th, 12:00 UTC

# Systems to try per centre, newest first. A centre's systems change about once a year;
# the first one the CDS accepts for this start date is used. Override with C3S_SYSTEMS,
# e.g. C3S_SYSTEMS="ecmwf:51,meteo_france:9,dwd:22".
CANDIDATES = {
    "ecmwf": ["52", "51"],
    "meteo_france": ["10", "9", "8"],
    "dwd": ["22", "21"],
    "cmcc": ["4", "35"],
    "ukmo": ["605", "604", "603"],
    "ncep": ["2"],
}


# --------------------------------------------------------------------------------------
# Settings
# --------------------------------------------------------------------------------------
def load_env() -> None:
    """Read KEY=VALUE lines from server/.env, then the project .env (never overrides)."""
    for f in (SERVER / ".env", SERVER.parent / ".env"):
        if not f.exists():
            continue
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def candidates() -> dict[str, list[str]]:
    raw = os.environ.get("C3S_SYSTEMS", "").strip()
    if not raw:
        return CANDIDATES
    out: dict[str, list[str]] = {}
    for part in raw.split(","):
        centre, _, system = part.strip().partition(":")
        if centre and system:
            out.setdefault(centre, []).append(system)
    return out


def latest_start(today: dt.date) -> dt.date:
    """The newest start date already published (the 1st of this or last month)."""
    start = today.replace(day=1)
    if today.day < PUBLISH_DAY:
        start = (start - dt.timedelta(days=1)).replace(day=1)
    return start


def add_months(d: dt.date, n: int) -> dt.date:
    m = d.month - 1 + n
    return dt.date(d.year + m // 12, m % 12 + 1, 1)


# --------------------------------------------------------------------------------------
# Download
# --------------------------------------------------------------------------------------
def download(start: dt.date) -> list[tuple[str, str, Path]]:
    import cdsapi  # imported here so --from-files works without it

    key = os.environ.get("CDS_API_KEY", "").strip()
    if not key:
        sys.exit("CDS_API_KEY is not set. Add it to the .env file (see the top of this script).")
    url = os.environ.get("CDS_API_URL", "https://cds.climate.copernicus.eu/api").strip()
    client = cdsapi.Client(url=url, key=key, quiet=True, progress=False)

    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    got: list[tuple[str, str, Path]] = []
    for centre, systems in candidates().items():
        for system in systems:
            target = DOWNLOADS / f"{start:%Y-%m}_{centre}_{system}.nc"
            if target.exists() and target.stat().st_size > 0:
                print(f"  {centre} system {system}: already downloaded")
                got.append((centre, system, target))
                break
            request = {
                "originating_centre": centre,
                "system": system,
                "variable": [VARIABLE],
                "product_type": ["monthly_mean"],
                "year": [f"{start.year}"],
                "month": [f"{start.month:02d}"],
                "leadtime_month": [str(m) for m in LEADS],
                "data_format": "netcdf",
                "area": AREA,
            }
            try:
                print(f"  {centre} system {system}: requesting ...", flush=True)
                client.retrieve(DATASET, request, str(target))
                got.append((centre, system, target))
                print(f"  {centre} system {system}: done")
                break
            except Exception as err:  # noqa: BLE001 - try the next system, report at the end
                target.unlink(missing_ok=True)
                msg = str(err).splitlines()[0][:160] if str(err) else type(err).__name__
                print(f"  {centre} system {system}: not available ({msg})")
        else:
            print(f"  {centre}: skipped - no system available for {start:%Y-%m}")
    return got


# --------------------------------------------------------------------------------------
# Processing
# --------------------------------------------------------------------------------------
def _decode(var):
    """Read a netCDF variable through h5py, applying fill values and packing."""
    import numpy as np

    v = var[()].astype("float64")
    for key in ("_FillValue", "missing_value"):
        if key in var.attrs:
            v[v == float(np.asarray(var.attrs[key]).ravel()[0])] = np.nan
    if "scale_factor" in var.attrs:
        v *= float(np.asarray(var.attrs["scale_factor"]).ravel()[0])
    if "add_offset" in var.attrs:
        v += float(np.asarray(var.attrs["add_offset"]).ravel()[0])
    return v


def _text(x) -> str:
    return x.decode() if isinstance(x, bytes) else str(x)


def _start_from(f, name: str) -> str | None:
    """'2026-12-01' from a CF time variable ('seconds since 1970-01-01', 'hours since ...')."""
    import numpy as np

    if name not in f:
        return None
    units = _text(f[name].attrs.get("units", ""))
    if " since " not in units:
        return None
    step, origin = units.split(" since ", 1)
    seconds = {"seconds": 1, "minutes": 60, "hours": 3600, "days": 86400}.get(step.strip().lower())
    if seconds is None:
        return None
    base = dt.datetime.fromisoformat(origin.strip().replace("Z", "").split(" UTC")[0].replace(" ", "T")[:19])
    first = float(np.asarray(f[name][()]).ravel()[0])
    return (base + dt.timedelta(seconds=first * seconds)).date().isoformat()


def read_system(path: Path):
    """One system's NetCDF-4 file -> (anomaly m/s as array [member, lead, lat, lon], lats, lons, start).

    Read with h5py rather than xarray/netCDF4: fewer compiled dependencies to install.
    """
    import h5py
    import numpy as np

    with h5py.File(path, "r") as f:
        data = [k for k, d in f.items() if isinstance(d, h5py.Dataset) and d.ndim >= 3]
        if not data:
            raise ValueError(f"{path.name}: no gridded variable")
        var = f[data[0]]
        dims = [(var.dims[i][0].name or "").lstrip("/").lower() if len(var.dims[i]) else "" for i in range(var.ndim)]
        values = _decode(var)

        def axis(*names):
            for i, d in enumerate(dims):
                if any(n in d for n in names):
                    return i
            return None

        ref = axis("reference_time", "time")
        start = None
        if ref is not None:
            start = _start_from(f, dims[ref])
            values = np.take(values, 0, axis=ref)
            dims = dims[:ref] + dims[ref + 1:]
        order = [axis(*n) for n in (("number", "member", "realization"), ("forecastmonth", "lead", "month"), ("lat",), ("lon",))]
        if None in order or len(set(order)) != 4 or len(dims) != 4:
            raise ValueError(f"{path.name}: unexpected dimensions {dims}")
        values = np.transpose(values, order)
        lats = np.asarray(f[dims[order[2]]][()], dtype=float)
        lons = np.asarray(f[dims[order[3]]][()], dtype=float)
        leads = np.asarray(f[dims[order[1]]][()], dtype=float) if dims[order[1]] in f else np.arange(values.shape[1]) + 1

    values = values[:, np.argsort(leads)]
    li, lj = np.argsort(-lats), np.argsort(lons)  # north to south, west to east
    return values[:, :, li][:, :, :, lj], lats[li], lons[lj], start


def build(files: list[tuple[str, str, Path]], start: dt.date | None) -> dict:
    import numpy as np

    systems, arrays = [], []
    grid = None
    for centre, system, path in files:
        values, lats, lons, file_start = read_system(path)
        if start is None and file_start:
            start = dt.date.fromisoformat(file_start[:10])
        if grid is None:
            grid = (lats, lons)
        else:
            # All C3S post-processed data share a 1 degree grid; map onto the first one.
            ii = [int(np.abs(lats - y).argmin()) for y in grid[0]]
            jj = [int(np.abs(lons - x).argmin()) for x in grid[1]]
            if max(abs(lats[ii] - grid[0])) > 0.01 or max(abs(lons[jj] - grid[1])) > 0.01:
                print(f"  {centre} system {system}: different grid, skipped")
                continue
            values = values[:, :, ii][:, :, :, jj]
        # Evenly spaced members, the same ones in every month, so each run stays one
        # coherent season. Members with no data at all are dropped first.
        valid = [i for i in range(values.shape[0]) if not np.isnan(values[i]).all()]
        take = min(MEMBERS_PER_SYSTEM, len(valid))
        keep = sorted({valid[round(k * (len(valid) - 1) / max(1, take - 1))] for k in range(take)})
        arrays.append(values[keep])
        systems.append({"centre": centre, "system": system, "members": len(keep)})
    if not arrays:
        raise SystemExit("No forecast files to process.")
    if start is None:
        raise SystemExit("Could not tell the forecast start date; pass --start YYYY-MM.")

    lats, lons = grid
    leads = min(a.shape[1] for a in arrays)
    months = [add_months(start, k) for k in range(leads)]
    secs = np.array([calendar.monthrange(m.year, m.month)[1] * 86400 for m in months], dtype=float)
    # m/s -> mm per month
    stack = np.concatenate([a[:, :leads] * secs[None, :, None, None] * 1000.0 for a in arrays], axis=0)

    cells = []
    for i in range(len(lats)):
        row = []
        for j in range(len(lons)):
            v = stack[:, :, i, j]
            if np.isnan(v).any():
                row.append(None)  # sea, or a system without data here
            else:
                row.append([[int(round(x)) for x in v[:, k]] for k in range(leads)])
        cells.append(row)

    published = dt.date(start.year, start.month, PUBLISH_DAY)
    return {
        "source": "Copernicus C3S multi-system seasonal forecast",
        "dataset": DATASET,
        "start": start.isoformat(),
        "issued": published.isoformat(),
        "nextUpdate": add_months(published, 1).replace(day=PUBLISH_DAY).isoformat(),
        "builtAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "systems": systems,
        "runCount": int(stack.shape[0]),
        "units": "mm anomaly per month vs each system's 1993-2016 hindcast",
        "grid": {"lat0": float(lats[0]), "lon0": float(lons[0]), "dlat": float(lats[1] - lats[0]), "dlon": float(lons[1] - lons[0]),
                 "nlat": int(len(lats)), "nlon": int(len(lons))},
        "months": [{"ym": f"{m:%Y-%m}", "month": m.month} for m in months],
        "cells": cells,
    }


def write(data: dict) -> None:
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=OUT_FILE.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    os.replace(tmp, OUT_FILE)  # the API never sees a half-written file


def main() -> None:
    ap = argparse.ArgumentParser(description="Download the C3S seasonal rainfall forecast for India.")
    ap.add_argument("--from-files", nargs="+", metavar="NC", help="build from already downloaded files named <start>_<centre>_<system>.nc")
    ap.add_argument("--start", help="start month YYYY-MM (default: the latest published)")
    args = ap.parse_args()
    load_env()

    start = dt.date.fromisoformat(args.start + "-01") if args.start else None
    if args.from_files:
        files = []
        for p in map(Path, args.from_files):
            parts = p.stem.split("_")
            centre, system = ("_".join(parts[1:-1]), parts[-1]) if len(parts) >= 3 else (p.stem, "?")
            files.append((centre, system, p))
    else:
        start = start or latest_start(dt.date.today())
        print(f"C3S seasonal forecast, start {start:%B %Y}")
        files = download(start)

    data = build(files, start)
    write(data)
    print(f"Wrote {OUT_FILE.relative_to(SERVER)}: {len(data['systems'])} systems, {data['runCount']} runs, "
          f"{data['months'][0]['ym']} to {data['months'][-1]['ym']}, grid {data['grid']['nlat']}x{data['grid']['nlon']}")


if __name__ == "__main__":
    main()
