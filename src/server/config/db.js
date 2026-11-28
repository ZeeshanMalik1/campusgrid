import mongoose from 'mongoose';

const cached = global._campusgridMongoose || { conn: null, isMongoConnected: false, attemptedAt: 0 };
global._campusgridMongoose = cached;

export const connectDB = async () => {
  if (cached.isMongoConnected && mongoose.connection.readyState === 1) {
    return true;
  }
  // Avoid retrying failed MongoDB connections on every single request within 30s
  if (cached.attemptedAt && Date.now() - cached.attemptedAt < 30000 && !cached.isMongoConnected) {
    return false;
  }
  cached.attemptedAt = Date.now();
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/campusgrid';
  try {
    mongoose.set('strictQuery', false);
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    cached.conn = conn;
    cached.isMongoConnected = true;
    return true;
  } catch (err) {
    cached.isMongoConnected = false;
    console.warn(`[MongoDB] Connection unavailable (${err.message}). Using local JSON store (data.json).`);
    return false;
  }
};

export const getDbStatus = () => ({
  isMongoConnected: Boolean(cached.isMongoConnected && mongoose.connection.readyState === 1),
  type: cached.isMongoConnected && mongoose.connection.readyState === 1 ? 'mongodb' : 'json_file_store',
  jsonStoreReady: true,
});
