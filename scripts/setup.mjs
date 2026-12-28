import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envExamplePath = path.join(root, '.env.example');
const envPath = path.join(root, '.env');

console.log('\n⚡ SnapCut AI — Project Setup\n');

if (!fs.existsSync(envPath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('✅ Created .env from .env.example');
} else {
  console.log('ℹ️  .env already exists (leaving untouched)');
}

console.log('\nNext deployment steps:');
console.log('  1. Run supabase/schema.sql inside your Supabase SQL Editor.');
console.log('  2. Configure an unsigned Cloudinary upload preset limited to folder snapcut-temp/.');
console.log('  3. Import all JSON files inside n8n/ into n8n Cloud & configure secrets.');
console.log('  4. Fill real credentials into .env and run: npm run verify:env');
console.log('  5. Launch local server: npm run dev\n');
