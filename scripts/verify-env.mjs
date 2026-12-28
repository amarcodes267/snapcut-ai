import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envPath = path.join(root, '.env');
const envLocalPath = path.join(root, '.env.local');

const REQUIRED = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_CLOUDINARY_CLOUD_NAME',
  'VITE_CLOUDINARY_UPLOAD_PRESET',
  'VITE_N8N_PROCESS_WEBHOOK_URL',
  'VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL',
  'VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL',
  'VITE_RAZORPAY_KEY_ID',
];

const OPTIONAL = [
  'VITE_APP_URL',
  'VITE_N8N_CONTACT_WEBHOOK_URL',
  'VITE_PUBLIC_API_BASE_URL',
];

const URL_KEYS = new Set([
  'VITE_APP_URL',
  'VITE_SUPABASE_URL',
  'VITE_N8N_PROCESS_WEBHOOK_URL',
  'VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL',
  'VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL',
  'VITE_N8N_CONTACT_WEBHOOK_URL',
  'VITE_PUBLIC_API_BASE_URL',
]);

const FORBIDDEN_VITE_PATTERNS = [
  /SERVICE_ROLE/i,
  /SECRET/i,
  /REMOVE_BG/i,
  /PRIVATE_KEY/i,
  /API_SECRET/i,
  /CLOUDINARY_API_KEY/i,
];

function parseEnvFile(filePath, targetMap) {
  if (!fs.existsSync(filePath)) return false;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const rawVal = trimmed.slice(idx + 1).trim();
    const value = rawVal.replace(/^(['"])(.*)\1$/, '$2');
    targetMap.set(key, value);
  }
  return true;
}

const map = new Map();
const hasEnv = parseEnvFile(envPath, map);
const hasEnvLocal = parseEnvFile(envLocalPath, map);

if (!hasEnv && !hasEnvLocal) {
  console.error('❌ Missing .env and .env.local files. Run `npm run setup` first.');
  process.exit(1);
}

console.log('\n🔎 SnapCut AI — Environment Validation');
console.log(`   Sources loaded: ${[hasEnv ? '.env' : null, hasEnvLocal ? '.env.local (override)' : null].filter(Boolean).join(', ')}\n`);

function isPlaceholder(value) {
  return !value || value.includes('YOUR_') || value.includes('<set in');
}

function isValidUrl(key, value) {
  try {
    const parsed = new URL(value);
    if (key === 'VITE_APP_URL') {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

let missing = 0;
let invalid = 0;
let secretLeaks = 0;

// 1. Secret leak check across all VITE_* keys
for (const key of map.keys()) {
  if (!key.startsWith('VITE_')) continue;
  if (FORBIDDEN_VITE_PATTERNS.some((re) => re.test(key))) {
    console.error(`🚨 SECURITY ERROR: Private secret variable must NOT use VITE_ prefix: ${key}`);
    secretLeaks += 1;
  }
}

// 2. Required frontend variables
console.log('Required variables:');
for (const key of REQUIRED) {
  const value = map.get(key);
  if (isPlaceholder(value)) {
    console.log(`  ⚠️  Missing or placeholder: ${key}`);
    missing += 1;
    continue;
  }
  if (URL_KEYS.has(key) && !isValidUrl(key, value)) {
    console.log(`  ❌ Invalid URL (must use https://): ${key}`);
    invalid += 1;
    continue;
  }
  if (key === 'VITE_RAZORPAY_KEY_ID') {
    if (value.startsWith('rzp_live_')) {
      console.log(`  ⚠️  Configured (LIVE key detected — confirm intentional!): ${key}`);
      continue;
    }
    if (!value.startsWith('rzp_test_')) {
      console.log(`  ❌ Expected rzp_test_... (or rzp_live_...) prefix: ${key}`);
      invalid += 1;
      continue;
    }
  }
  console.log(`  ✅ Configured: ${key}`);
}

// 3. Optional frontend variables
console.log('\nOptional variables:');
for (const key of OPTIONAL) {
  const value = map.get(key);
  if (isPlaceholder(value)) {
    console.log(`  ⚪ Not configured (optional): ${key}`);
    continue;
  }
  if (URL_KEYS.has(key) && !isValidUrl(key, value)) {
    console.log(`  ❌ Invalid URL: ${key}`);
    invalid += 1;
    continue;
  }
  console.log(`  ✅ Configured: ${key}`);
}

console.log('');
if (secretLeaks > 0) {
  console.error(`🚨 ${secretLeaks} forbidden secret variable(s) exposed via VITE_*! Remove immediately.`);
}
if (invalid > 0) {
  console.error(`❌ ${invalid} variable(s) have invalid format.`);
}
if (missing > 0) {
  console.log(`⚠️  ${missing} required variable(s) still need real credentials before deployment.`);
}

if (secretLeaks > 0 || invalid > 0 || missing > 0) {
  process.exit(1);
}

console.log('🎉 All required frontend environment variables are configured safely!');
