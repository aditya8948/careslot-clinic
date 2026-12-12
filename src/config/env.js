const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  port: Number(process.env.PORT) || 3000,
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_clinic_capstone_secret_change_me',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  email: {
    host: process.env.EMAIL_HOST || '',
    port: Number(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === 'true' || Number(process.env.EMAIL_PORT) === 465,
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASS || '',
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER || 'no-reply@careslot-clinic.local',
  },
  cashfree: {
    appId: process.env.CASHFREE_APP_ID || '',
    secretKey: process.env.CASHFREE_SECRET_KEY || '',
    apiUrl: (process.env.CASHFREE_API_URL || 'https://sandbox.cashfree.com/pg/orders').replace(/\/+$/, ''),
    apiVersion: process.env.CASHFREE_API_VERSION || '2023-08-01',
    mode:
      process.env.CASHFREE_MODE ||
      ((process.env.CASHFREE_API_URL || 'sandbox').includes('sandbox') ? 'sandbox' : 'production'),
  },
};

module.exports = config;
