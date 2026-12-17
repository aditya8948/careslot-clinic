# CareSlot Clinic

A doctor and clinic appointment booking web app built with Node.js, Express, MySQL (Sequelize), and plain HTML/CSS/JavaScript.

## Tech Stack

- **Frontend:** HTML, CSS, Vanilla JavaScript
- **Backend:** Node.js, Express
- **Database:** MySQL using Sequelize ORM (`mysql2` driver)
- **Payments & Email:** Cashfree Sandbox REST API + JS SDK v3, Nodemailer
- **Docs:** OpenAPI 3.0 + Swagger UI (`/api-docs`)

## Running It Locally

Make sure you have:
- **Node.js**
- **MySQL** running locally

### 1. Install packages

```bash
npm install
```

### 2. Set up environment variables
### 3. Seed sample data & start the app

Starting the server (or running `npm run seed`) creates the database and syncs all tables and relationships automatically via Sequelize:

```bash
npm run seed
npm run dev
```

Once running, open:
- App: [http://localhost:3000](http://localhost:3000)
- Swagger API Docs: [http://localhost:3000/api-docs](http://localhost:3000/api-docs)

## Demo Account

After running `npm run seed`, you can use the quick-login button on `/login.html` or type these patient credentials:

- **Patient:** `patient@clinic.com` / `Patient@123`

To seed an admin account, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (and optionally `ADMIN_NAME` / `ADMIN_PHONE`) in `.env` before running `npm run seed`.
