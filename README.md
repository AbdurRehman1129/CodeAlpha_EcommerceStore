# CodeShop - Simple E-commerce Store

A full-stack e-commerce web app built for the **CodeAlpha Full Stack Development internship (Task 1)**.

## Features
- Product listing with search, category filter, price range, sorting and pagination
- Product details page with quantity selector and related products
- Shopping cart (saved in the browser, re-checked against live prices and stock)
- User registration and login (JWT authentication, bcrypt password hashing)
- Checkout and order processing (prices calculated on the server, stock reduced safely)
- Order history and order details with a status timeline
- Admin dashboard: add, edit and delete products, and update order statuses
- Staff accounts with roles and permissions (Shopify-style): a Super Admin adds staff, builds custom roles, suspends or removes accounts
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
    models/          User, Product, Order, Role
    routes/          auth, products, orders, admin (staff, roles, customers)
    middleware/      auth (protect, requirePermission, superAdminOnly)
    lib/             permissions (permission list), bootstrap (creates roles on start)
    scripts/         make-super-admin.js (recovery tool)
    seed.js          sample products and the first Super Admin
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

**First Super Admin (created by the seed script):** `admin@shop.com` / `admin123`
This is for demo data only. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` before seeding to use your own.

## Staff, roles and permissions
The seed script creates only the first **Super Admin**. After logging in as that account, open **Admin panel** and use:
- **Staff** - add staff accounts, change someone's role, suspend / reactivate, reset a password (Super Admin only), remove admin access or delete the account.
- **Customers** - see customers with their order count and total spent, suspend or delete accounts, or promote a customer to staff ("Make staff").
- **Roles** - create custom roles and tick exactly which permissions they get. Starter roles (Manager, Product Manager, Order Manager, Support) are created on first start and can be edited or deleted.

Permissions: `products.view/create/edit/delete`, `orders.view/update`, `customers.view`, `users.view/manage`, `roles.manage`. To add a new one, add it to `server/lib/permissions.js`.

Rules enforced on the server:
- The **Super Admin** role is locked (always has every permission) and cannot be edited or deleted. There is always at least one active Super Admin.
- Only a Super Admin can create other Super Admins or reset someone's password.
- Other staff can only hand out roles and permissions they hold themselves, and cannot change accounts with more access than their own.
- You cannot change, suspend or delete your own account from the staff screen.
- Role changes and suspensions apply immediately (permissions are checked on every request, not stored in the login token).

**Upgrading an existing database:** just start the server. Any account that was already `admin` is linked to Super Admin automatically, so nothing is lost. Locked out? Run `npm run make-super-admin -- you@example.com` (from `server/`) to promote an existing account without touching products.

## API overview
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | public | Create an account |
| POST | `/api/auth/login` | public | Log in, returns a JWT |
| GET | `/api/auth/me` | user | Current user |
| GET | `/api/products` | public | List products (`search`, `category`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`) |
| GET | `/api/products/categories` | public | List categories |
| GET | `/api/products/:id` | public | Product details |
| POST / PUT / DELETE | `/api/products[/:id]` | `products.create` / `.edit` / `.delete` | Manage products |
| POST | `/api/orders` | user | Place an order |
| GET | `/api/orders/my` | user | My orders |
| GET | `/api/orders/:id` | owner or `orders.view` | Order details |
| GET | `/api/orders` | `orders.view` | All orders |
| PUT | `/api/orders/:id/status` | `orders.update` | Update order status |
| GET | `/api/admin/users?type=staff\|customer` | `users.view` / `customers.view` | List staff or customers |
| POST | `/api/admin/users` | `users.manage` | Create a staff account |
| PUT / DELETE | `/api/admin/users/:id` | `users.manage` | Change role, suspend, reset password / delete |
| GET | `/api/admin/roles`, `/api/admin/permissions` | staff | Roles and the permission list |
| POST / PUT / DELETE | `/api/admin/roles[/:id]` | `roles.manage` | Manage roles |

## Security notes
- Passwords are hashed with bcrypt and never returned by the API.
- Order totals are always calculated on the server from database prices.
- Stock is reserved with atomic conditional updates, and restored if an order fails.
- Admin routes are protected on the server by permission checks, not only hidden in the UI.
- All user-controlled text is escaped before being rendered in the browser.
- Cancelling an order returns its items to stock (cancelled orders can't be reopened).

## Screenshots
<img width="1918" height="946" alt="image" src="https://github.com/user-attachments/assets/461d78d7-ddf3-4467-8a32-b1f5920e8e8e" />

<img width="959" height="473" alt="image" src="https://github.com/user-attachments/assets/ccc0f138-f936-4ac3-92ba-b753f36b39fa" />

## Author
Abdur Rehman - built during the CodeAlpha internship.
