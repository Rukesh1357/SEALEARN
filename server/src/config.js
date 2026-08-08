import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

// Corporate networks (e.g. TCS) TLS-intercept outbound HTTPS with an internal CA that
// Node's bundled trust store doesn't know about. Trust it explicitly here rather than
// disabling certificate verification.
const corpCaBundle = path.join(ROOT_DIR, 'certs', 'tcs-corporate-ca-bundle.pem');
if (!process.env.NODE_EXTRA_CA_CERTS) {
  process.env.NODE_EXTRA_CA_CERTS = corpCaBundle;
}
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const DB_PATH = path.join(DATA_DIR, 'platform.db');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

export const PORT = Number(process.env.PORT || 4000);

export const GENAI = {
  baseUrl: process.env.GENAI_BASE_URL || 'https://genailab.tcs.in',
  apiKey: process.env.GENAI_API_KEY || '',
};

export const MODELS = {
  reconstruct: process.env.MODEL_RECONSTRUCT || 'azure/genailab-maas-gpt-4.1-mini',
  analysis: process.env.MODEL_ANALYSIS || 'azure/genailab-maas-gpt-4.1',
  recommendation: process.env.MODEL_RECOMMENDATION || 'azure/genailab-maas-gpt-4.1',
  learning: process.env.MODEL_LEARNING || 'azure/genailab-maas-gpt-4.1-mini',
  chatbot: process.env.MODEL_CHATBOT || 'genailab-maas-gpt-35-turbo',
  embedding: process.env.MODEL_EMBEDDING || 'azure/genailab-maas-text-embedding-3-large',
  voice: process.env.MODEL_VOICE || 'azure/genailab-maas-whisper',
};

// Keyed by ROLE (not model id) — multiple roles legitimately share the same underlying
// model deployment (e.g. Analysis + Recommendation both use gpt-4.1), so a model-id-keyed
// map would silently lose one label to the other.
export const ROLE_LABELS = {
  reconstruct: 'Reconstruct Agent',
  analysis: 'Analysis Agent',
  recommendation: 'Recommendation Agent',
  learning: 'Learning Agent',
  chatbot: 'AI Assistant (Chat)',
  embedding: 'GraphRAG Embeddings',
  voice: 'AI Assistant (Voice)',
};

export const FEED = {
  tickMs: Number(process.env.FEED_TICK_MS || 30000),
  minPerTick: Number(process.env.FEED_MIN_PER_TICK || 1),
  maxPerTick: Number(process.env.FEED_MAX_PER_TICK || 1),
};

export const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174,http://localhost:5175').split(',');

// ---- Channel taxonomy ----
export const CUSTOMER_COMPLAINT_CHANNELS = ['Customer Support', 'Social Media', 'Email', 'Chat', 'CRM'];
export const INTERNAL_FAILURE_CHANNELS = ['ServiceNow', 'Jira', 'SAP', 'Monitoring Tools', 'DevOps', 'ITSM', 'Security Operations'];
export const ALL_CHANNELS = [...CUSTOMER_COMPLAINT_CHANNELS, ...INTERNAL_FAILURE_CHANNELS];

export const CATEGORY = {
  CUSTOMER_COMPLAINT: 'customer_complaint',
  INTERNAL_FAILURE: 'internal_failure',
};

export function categoryForChannel(channel) {
  return CUSTOMER_COMPLAINT_CHANNELS.includes(channel) ? CATEGORY.CUSTOMER_COMPLAINT : CATEGORY.INTERNAL_FAILURE;
}

// This platform is scoped to a single furniture manufacturer & retailer — not a
// multi-brand marketplace. Every synthetic record belongs to this one company.
export const COMPANY_NAME = 'Jack Furniture';
export const RETAIL_BRANDS = [COMPANY_NAME];

// Showroom / distribution-center cities — the varying location dimension now that
// brand is fixed to a single company.
export const CITIES = ['Dallas', 'Chicago', 'Atlanta', 'Seattle', 'Toronto', 'London', 'Mumbai', 'Berlin', 'Paris', 'Singapore', 'Sydney', 'Madrid'];
