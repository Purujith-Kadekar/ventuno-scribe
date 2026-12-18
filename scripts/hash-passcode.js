// Usage: npm run hash-passcode -- "your long passcode"     (prints the value for OWNER_PASSCODE_HASH)
const A = require('../lib/auth');
const crypto = require('crypto');
const pass = process.argv[2];
if (!pass) { console.error('Usage: npm run hash-passcode -- "your passcode (10+ characters)"'); process.exit(1); }
console.log('OWNER_PASSCODE_HASH=' + A.hashPasscode(pass));
console.log('SESSION_SECRET=' + crypto.randomBytes(32).toString('hex'));
console.log('VENTUNO_API_KEY=' + crypto.randomBytes(32).toString('hex'));
console.error('\nPaste these into Vercel -> Settings -> Environment Variables. Keep VENTUNO_API_KEY for the board.');
