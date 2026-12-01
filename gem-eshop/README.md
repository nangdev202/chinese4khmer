# GEMCambo storefront

A responsive React, TypeScript, Vite, and Tailwind CSS digital-goods storefront with an Express and MySQL API. The storefront supports English and Khmer.

![GemCambo Storefront](https://via.placeholder.com/1200x400/1f2937/ffffff?text=GemCambo+Storefront)

## Live Demo

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001

## Features

### Storefront

- **Multilingual support**: English and Khmer languages
- **Product catalog**: 33 digital goods across 4 categories, including 15 top-up products
- **Responsive design**: Mobile-first approach with Tailwind CSS
- **Product browsing**: Filter by category, search functionality
- **Shopping cart**: Add/remove items, update quantities
- **User authentication**: Login/signup with JWT
- **Wishlist**: Save favorite products
- **Order management**: Create and view orders

### Backend API

- **Product API**: `GET /api/products`, `GET /api/products/:id`
- **Authentication**: Register, login, me endpoint
- **Wishlist**: Add/remove products, view wishlist
- **Orders**: Create orders, view order history
- **Profile**: Update user information
- **Support tickets**: Submit and manage support tickets
- **Bakong payment integration**: Dynamic KHQR generation and payment status checks

### Database

- **MariaDB 10.4.28** (XAMPP)
- **gem_eshop** database with initial catalog seeded
- 33 products in 4 categories: Software, Games, Top-up, Gift cards
- Tables: users, products, categories, orders, order_items, wishlists, support_tickets, payment_transactions

![GemCambo Storefront](https://via.placeholder.com/1200x400/1f2937/ffffff?text=GemCambo+Storefront)

## Live Demo

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001

## Features

### Storefront

- **Multilingual support**: English and Khmer languages
- **Product catalog**: 33 digital goods across 4 categories, including 15 top-up products
- **Responsive design**: Mobile-first approach with Tailwind CSS
- **Product browsing**: Filter by category, search functionality
- **Shopping cart**: Add/remove items, update quantities
- **User authentication**: Login/signup with JWT
- **Wishlist**: Save favorite products
- **Order management**: Create and view orders

### Backend API

- **Product API**: `GET /api/products`, `GET /api/products/:id`
- **Authentication**: Register, login, me endpoint
- **Wishlist**: Add/remove products, view wishlist
- **Orders**: Create orders, view order history
- **Profile**: Update user information
- **Support tickets**: Submit and manage support tickets
- **Bakong payment integration**: Dynamic KHQR generation and payment status checks

### Database

- **MariaDB 10.4.28** (XAMPP)
- **gem_eshop** database with initial catalog seeded
- 33 products in 4 categories: Software, Games, Top-up, Gift cards
- Tables: users, products, categories, orders, order_items, wishlists, support_tickets, payment_transactions

## Quick Start

### Prerequisites

- [XAMPP](https://www.apachefriends.org/) (includes MariaDB) OR MySQL 8.0+
- Node.js 20+
- npm or yarn

### Installation

```bash
# 1. Clone and install dependencies
git clone <repository-url>
cd gem-eshop
npm install

# 2. Set up environment
cp .env.example .env
# Edit .env with your configuration (MySQL credentials, JWT_SECRET, Bakong credentials)

# 3. Start MariaDB/MySQL
# If using XAMPP: /Applications/XAMPP/xamppfiles/bin/mysql.server start

# 4. Create database and run migrations
npm run migrate
# This creates the gem_eshop database and seeds 33 initial products

# 5. Start the development servers
npm run dev:full
# - Frontend: http://localhost:5173
# - API: http://localhost:3001
```

### Alternative: Single command setup

```bash
cp .env.example .env
npm run migrate
npm run dev:full
```

## API Endpoints

### Products

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/products | List products with optional category and search |
| GET | /api/products/:productId | Get product by ID |

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/signup | Register with email and password |
| POST | /api/auth/login | Sign in with email and password |
| POST | /api/auth/logout | Clear the session |
| GET | /api/auth/me | Get the current user profile (auth required) |
| GET | /api/auth/telegram/config | Check whether Telegram login is configured |
| GET | /api/auth/telegram/start | Begin Telegram OpenID Connect login |
| GET | /api/auth/telegram/callback | Handle Telegram's authorization redirect |
| POST | /api/auth/telegram/complete | Finish a new Telegram account with an email |

### Wishlist

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/wishlist | View user's wishlist (auth required) |
| POST | /api/wishlist | Add product to wishlist (auth required) |
| DELETE | /api/wishlist/:productId | Remove product from wishlist (auth required) |

### Orders

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/orders | View order history (auth required) |
| POST | /api/orders | Create new order (auth required) |

### Bakong payments

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/payments/bakong/qr | Generate or retrieve the current order QR (auth required; body: `orderId`) |
| POST | /api/payments/bakong/status | Check the current order payment status (auth required; body: `orderId`) |

### Profile

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/profile | View user profile (auth required) |
| PUT | /api/profile | Update user profile (auth required) |

### Support

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/support/tickets | Submit support ticket |

### Admin

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/admin/orders | View all orders (admin only) |

## Environment Configuration

Copy `.env.example` to `.env` and configure:

```env
# MySQL Configuration
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=gem_eshop
MYSQL_USER=root
MYSQL_PASSWORD=

# Server Configuration
NODE_ENV=development
APP_URL=http://localhost:5173
API_PORT=3001
VITE_API_BASE_URL=http://localhost:3001

# Optional Telegram OIDC Login
# Configure a Login Widget client for @GemLoginBot in @BotFather, then register:
# http://localhost:3001/api/auth/telegram/callback
# Use the numeric Client ID and Client Secret from BotFather.
# Keep the Client Secret in your local .env file; do not commit or share it.
TELEGRAM_CLIENT_ID=
TELEGRAM_CLIENT_SECRET=
TELEGRAM_REDIRECT_URI=http://localhost:3001/api/auth/telegram/callback

# Bakong merchant details and API access token
BAKONG_API_URL=https://api-bakong.nbc.gov.kh
BAKONG_CURRENCY=USD
BAKONG_ACCOUNT_ID=       # Merchant Bakong account ID issued by your bank
BAKONG_MERCHANT_NAME=    # Registered merchant name (max 25 characters)
BAKONG_MERCHANT_CITY=    # Registered merchant city (max 15 characters)
BAKONG_MERCHANT_ID=      # Merchant ID issued by your bank
BAKONG_ACQUIRING_BANK=   # Acquiring bank name/code issued by your bank
BAKONG_API_TOKEN=        # Token from https://api-bakong.nbc.gov.kh/
BAKONG_QR_EXPIRY_SECONDS=600

# Security
JWT_SECRET=your-32-character-secret-or-longer
```

Bakong QR generation requires all six merchant/account settings and the API token shown above. If any are missing, QR generation returns HTTP 503. Set them in your private `.env` file and restart the API; never commit or share the token.

Telegram login uses Telegram's OpenID Connect authorization-code flow with PKCE. New Telegram users are asked for an email address; an existing email is never linked automatically, so users with an existing account should sign in with that account instead.

## Database Schema

The migration script (`npm run migrate`) creates:

- **users** table: id, name, email, nullable passwordHash, nullable unique telegramId, isAdmin, createdAt, updatedAt
- **categories** table: id, name, slug, createdAt
- **products** table: id, categoryId, name, price, priceLabel, badge, art, image, symbol, detail, sourceUrl, isActive, createdAt, updatedAt
- **orders** table: id, userId, name, email, itemCount, total, status, paymentReference, paymentQr, paymentExpiresAt, createdAt, updatedAt
- **order_items** table: id, orderId, productId, productName, unitPrice, playerId
- **payment_transactions** table: id, orderId, provider, amount, currency, reference, qrPayload, status, createdAt, updatedAt
- **digital_deliveries** table: id, orderItemId, status, deliveryData, deliveredAt, createdAt, updatedAt
- **wishlist_items** table: id, userId, productId, productName, createdAt
- **support_tickets** table: id, userId, name, email, subject, message, status, createdAt, updatedAt

Also creates indexes on foreign keys and frequently queried columns.

## Available Routes (Frontend)

| Route | Description |
|-------|-------------|
| / | Home page with featured products |
| /products/:productId | Product detail page |
| /login | Login page |
| /signup | Signup page |
| /checkout | Checkout page |
| /orders | Order history page |
| /profile | User profile page |
| /wishlist | Wishlist page |
| /help | Help/Support page |
| /admin | Admin dashboard (admin only) |

## Build & Validate

```bash
# Build the frontend
npm run build

# Lint the code
npm run lint

# Type check server
npm run typecheck:server
```

## Admin Access

To grant administrator access to an account:

```sql
UPDATE users SET isAdmin = TRUE WHERE email = 'admin@example.com';
```

**Important**: The admin API checks the `isAdmin` flag on every request. Do not expose administrator access through public signup. Existing data from another database is not automatically copied.

## Project Structure

```
gem-eshop/
├── dist/              # Built frontend assets
├── node_modules/      # Dependencies
├── public/            # Static assets
├── src/
│   ├── App.tsx        # Main React component
│   ├── index.tsx      # Entry point
│   ├── pages/         # Page components
│   ├── components/    # Reusable UI components
│   ├── i18n.tsx       # English/Khmer translations
│   ├── types/         # Shared TypeScript types
│   ├── data/          # Category presentation data
│   └── utils/         # Formatting helpers
├── server/
│   ├── app.ts         # Express app assembly
│   ├── config/        # Environment validation
│   ├── routes/        # API route groups
│   ├── controllers/   # HTTP validation and responses
│   ├── services/      # Business logic (auth, orders, payments)
│   ├── repositories/  # MySQL queries
│   ├── middleware/    # Auth and error handling
│   ├── migrate.ts     # Database migrations
│   ├── schema.sql     # SQL schema definition
│   └── migrations/    # Migration files
├── .env               # Environment variables (gitignored)
├── .env.example       # Environment template
├── package.json       # Project dependencies and scripts
└── vite.config.ts     # Vite configuration

## Notes

- The MySQL user must have permission to create the configured database and tables
- `.env` contains local credentials; **do not commit** it to version control
- Bakong checkout requires the merchant details and API token in `.env`; keep the token private and do not commit it
- The catalog is priced in USD, so `BAKONG_CURRENCY` must remain `USD`
- Dynamic KHQR codes are generated with the NBC KHQR SDK, expire within 10 minutes, and are checked through Bakong Open API
- Payment status checks use `POST /v1/check_transaction_by_md5`; the checkout status button contacts the server, which validates the amount, currency, and recipient before marking an order paid
- The product catalog API supports `GET /api/products` with optional `category` and `q` query parameters
- Orders create pending digital delivery records per line item; Bakong QR generation and status checks are recorded in `payment_transactions`

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is private and confidential.
