# JKJ AI Tools Marketplace

## Run locally

Install the root dependencies and start the frontend and API together:

```sh
npm install
npm start
```

The frontend runs at `http://localhost:5173` and the API at `http://localhost:4000`.
To run either process by itself, use `npm run dev` for Vite or `npm run server` for Express.

## Server configuration

MySQL is optional for local development. If it is unavailable, product requests use
the in-memory catalog and order requests use demo mode.

Configure the database with environment variables:

| Variable | Default |
| --- | --- |
| `PORT` | `4000` |
| `DB_HOST` | `localhost` |
| `DB_PORT` | `3306` |
| `DB_USER` | `root` |
| `DB_PASSWORD` | empty |
| `DB_NAME` | `jkj_db` |
| `DB_CONNECTION_LIMIT` | `10` |

Install or run the server independently with `npm install --prefix server` and
`npm start --prefix server`. Run its API tests with `npm test --prefix server`.

## API

- `GET /api/products` — list products
- `GET /api/products/:id` — get a product
- `POST /api/orders` — create an order
- `GET /api/orders?userId=:id` — list a user's orders
- `GET /api/orders/:id` — get an order

## Server layout

- `server/config` — runtime and database configuration
- `server/data` — in-memory fallback catalog
- `server/models` — database and fallback data access
- `server/controllers` — request handling
- `server/routes` — API route definitions
- `server/middleware` — validation and error handling
- `server/test` — API integration tests
