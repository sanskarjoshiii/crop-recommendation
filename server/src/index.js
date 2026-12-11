import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';

import { initModel, getStats } from './ml/model.js';
import { assertJwtSecret } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import predictRoutes from './routes/predict.js';
import adminRoutes from './routes/admin.js';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/crop_recommend';

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    model: getStats(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/predict', predictRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Central error handler — log the detail, return something a user can act on.
app.use((err, req, res, _next) => {
  console.error(`  [error] ${req.method} ${req.originalUrl}:`, err.message);
  res.status(err.status || 500).json({ error: 'Something went wrong on our side. Please try again.' });
});

async function start() {
  console.log('\n  Explainable AI-based Crop Recommendation System');
  console.log('  Group 16 · FF No. 180\n');

  // Fail before accepting any traffic if sessions cannot be signed securely.
  try {
    assertJwtSecret();
  } catch (err) {
    console.error(`  Configuration error\n\n  ${err.message}\n`);
    process.exit(1);
  }

  initModel();

  try {
    await mongoose.connect(MONGO_URI);
    console.log(`  Database   : connected (${mongoose.connection.name})`);
  } catch (err) {
    console.error(`\n  Could not connect to MongoDB at ${MONGO_URI}`);
    console.error(`  ${err.message}`);
    console.error('  Is the MongoDB service running?\n');
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`  API        : http://localhost:${PORT}\n`);
  });

  // Without this, a port clash surfaces as an unhandled 'error' event and a raw stack
  // trace, which says nothing about how to fix it.
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n  Port ${PORT} is already in use.`);
      console.error('  Another copy of this server is most likely still running.\n');
      console.error('  Free the port:');
      console.error(`      npm run stop`);
      console.error('  ...or run this one somewhere else:');
      console.error(`      $env:PORT=5001; npm run dev\n`);
    } else {
      console.error(`\n  Could not start the server: ${err.message}\n`);
    }
    process.exit(1);
  });
}

start();
