import mongoose from 'mongoose';
import { Assessment } from '@/server/models/index';
import { preparePracticeSite } from '@/server/services/practice/preparePracticeSite';
import { isPracticeSite } from '@/shared/practiceSite';

const globalCache = globalThis;

// Databases made before voided dues could be billed again still hold a stricter index, and Mongoose never drops one.
const dropRetiredIndex = async () => {
  try {
    await Assessment.collection.dropIndex('householdId_1_year_1_kind_1');
  } catch (error) {
    if (error.codeName !== 'IndexNotFound' && error.codeName !== 'NamespaceNotFound') {
      throw error;
    }
  }
};

const openConnection = async () => {
  const connection = await mongoose.connect(process.env.MONGODB_URI);
  await dropRetiredIndex();
  if (isPracticeSite(process.env)) {
    await preparePracticeSite();
  }
  return connection;
};

export const connectDb = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured.');
  }
  if (globalCache.reaMongooseConnection) {
    return globalCache.reaMongooseConnection;
  }
  if (!globalCache.reaMongoosePromise) {
    globalCache.reaMongoosePromise = openConnection();
  }
  try {
    globalCache.reaMongooseConnection = await globalCache.reaMongoosePromise;
  } catch (error) {
    globalCache.reaMongoosePromise = null;
    throw error;
  }
  return globalCache.reaMongooseConnection;
};
