# CodeShop - Simple E-commerce Store

A full-stack e-commerce web app built for the **CodeAlpha Full Stack Development internship (Task 1)**.

**Live demo:** _add your Render link here_
**Demo video:** _add your LinkedIn video link here_

## Features
- Product listing with search, category filter, price range, sorting and pagination
- Product details page with quantity selector and related products
- Shopping cart (saved in the browser, re-checked against live prices and stock)
- User registration and login (JWT authentication, bcrypt password hashing)
- Checkout and order processing (prices calculated on the server, stock reduced safely)
- Order history and order details with a status timeline
- Admin dashboard: add, edit and delete products, and update order statuses
- Responsive design for phones, tablets and desktops
- Smooth animations (animated hero, staggered product cards, hover effects, cart badge pop, order timeline, success checkmark) that switch off automatically for users who prefer reduced motion

## Tech stack
| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas with Mongoose |
| Auth | JSON Web Tokens, bcryptjs |

## Project structure
```
CodeAlpha_EcommerceStore/
  client/            static frontend (served by Express)
    index.html       product listing
    product.html     product details
    cart.html        shopping cart
    checkout.html    shipping details and place order
    orders.html      my orders
    order.html       order details
    login.html, register.html
    admin.html       admin dashboard
    css/, js/
  server/
    models/          User, Product, Order
    routes/          auth, products, orders
    middleware/      auth (protect, adminOnly)
    seed.js          sample products and admin account
    server.js
```

## Run it locally
1. Clone the repo and install dependencies:
   ```
   cd server
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your values:
   ```
   PORT=5000
   MONGO_URI=your MongoDB Atlas connection string
   JWT_SECRET=a long random string
   JWT_EXPIRES_IN=7d
   ```
3. Add sample products and an admin account:
   ```
   node seed.js
   ```
4. Start the server and open http://localhost:5000:
   ```
   npm run dev
   ```

**Demo admin account (created by the seed script):** `admin@shop.com` / `admin123`
This is for demo data only. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before seeding to use your own.

## API overview
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | public | Create an account |
| POST | `/api/auth/login` | public | Log in, returns a JWT |
| GET | `/api/auth/me` | user | Current user |
| GET | `/api/products` | public | List products (`search`, `category`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`) |
| GET | `/api/products/categories` | public | List categories |
| GET | `/api/products/:id` | public | Product details |
| POST / PUT / DELETE | `/api/products[/:id]` | admin | Manage products |
| POST | `/api/orders` | user | Place an order |
| GET | `/api/orders/my` | user | My orders |
| GET | `/api/orders/:id` | owner or admin | Order details |
| GET | `/api/orders` | admin | All orders |
| PUT | `/api/orders/:id/status` | admin | Update order status |

## Security notes
- Passwords are hashed with bcrypt and never returned by the API.
- Order totals are always calculated on the server from database prices.
- Stock is reserved with atomic conditional updates, and restored if an order fails.
- Admin routes are protected on the server, not only hidden in the UI.
- All user-controlled text is escaped before being rendered in the browser.
- Cancelling an order returns its items to stock (cancelled orders can't be reopened).

## Screenshots
_Add 2 or 3 screenshots here (home page, cart, admin dashboard)._

## Author
Abdur Rehman - built during the CodeAlpha internship.
