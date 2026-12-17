# CSPL Auction

A MERN-stack auction admin demo. The dashboard starts with four placeholder teams; configure 2–12 teams and a starting points budget for each team in **Auction setup**. Team names and logos are placeholders and can be customized when you provide the final assets.

## Requirements

- Node.js 20.19+
- MongoDB running locally, or a MongoDB connection string

## Run locally

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Start the server and frontend:

   ```sh
   npm run dev
   ```

3. Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

The API reads its configuration from `server/.env`. Keep your existing `MONGODB_URI` value and add `ADMIN_USERNAME` and `ADMIN_PASSWORD` using the placeholders in `server/.env.example`. Replace those placeholders with private credentials. The server generates a random session-signing key at startup, so you do not need to configure one; signing in again is required after a server restart. `.env` files are ignored by Git so your connection string and credentials stay local. The API listens on port `4000`.

## Deploy to Render

The included `render.yaml` deploys the frontend and API as **one Render web service**. Express serves the built React app and API from the same URL; this is important because the current login uses same-origin cookies. Do not create a separate Render Static Site for this setup.

### 1. Prepare MongoDB

Render cannot connect to MongoDB running only on your computer. Use a remotely reachable MongoDB service, such as MongoDB Atlas, and make sure:

- You have a database user with read/write access to the auction database.
- The connection string uses the remote cluster hostname (usually `mongodb+srv://...`), not `localhost` or `127.0.0.1`.
- The cluster network access list allows connections from your Render service's outbound IP addresses. Avoid `0.0.0.0/0` except for temporary testing.

### 2. Push the project to GitHub

Create an empty repository on GitHub. From the project folder in the VS Code PowerShell terminal, run:

```powershell
git init
git add .
git status --short
```

Check that `server\.env` is **not** listed before committing. The project `.gitignore` excludes it. If you have already added that file to Git's tracking list, remove it from tracking (this keeps the local file):

```powershell
git rm --cached -- server\.env
```

Then commit and connect the empty GitHub repository:

```powershell
git commit -m "Prepare CSPL Auction for Render"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Replace the GitHub URL with your repository's URL. Never push `.env`, MongoDB credentials, or admin passwords.

### 3. Create the Render service

1. Sign in to Render and choose **New → Blueprint**.
2. Connect GitHub if prompted, then select your repository and the `main` branch.
3. Render reads `render.yaml`. It creates a web service named `cspl-auction` and asks for the values marked `sync: false`.
4. Enter these values in Render's environment prompt (or later under the service's **Environment** settings):
   - `MONGODB_URI`: your remote MongoDB connection string.
   - `ADMIN_USERNAME`: the admin login name you want.
   - `ADMIN_PASSWORD`: a strong, private admin password.
5. Do not add `PORT` or `SESSION_SECRET`. Render supplies the port; the app generates its session-signing key when it starts.
6. Choose **Apply** or **Deploy Blueprint**. The build runs `npm ci --include=dev && npm run build`; the start command is `npm start`.

### 4. Verify the deployment

1. In Render, open the service's **Logs**. Wait for the build to finish and for the API to connect to MongoDB and start.
2. Open the service's `onrender.com` URL. The CSPL Auction sign-in page should load.
3. Choose **Admin login** and use the credentials configured in Render.
4. Open **Teams & squads** and set a password for every team. Team users sign in with the exact team name and the password set here.
5. If the deployment fails, check the Render logs for a MongoDB connection error. Recheck `MONGODB_URI`, the database user's permissions, and Atlas network access.

Render may put free services to sleep when idle, so the first visit after inactivity can take longer. A server restart invalidates existing sessions; users can sign in again. Push future code changes to GitHub to trigger a redeploy.

## Sign-in and permissions

- Choose **Admin login** and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `server/.env`.
- Admins can add and manage teams, set or reset each team's password, manage players and auction results, assign unsold players, and download CSV exports.
- Team accounts sign in with the exact team name and password set by the admin. When editing a team, enter a password to set or reset it; leave the password blank to keep the current one.
- Team accounts can view only their own squad, auction player statuses, and the unsold list. They cannot change auction data or download admin CSV exports.
- Team passwords are stored as salted scrypt hashes. Sign-in uses an HTTP-only session cookie. Existing teams without passwords must have a password set by the admin before team sign-in works.

## Auction workflow

- Choose **Add a player**, enter their name, role and final bid (use `0` for a free transfer), then tap the winning team.
- The team’s balance is reduced immediately and the player is assigned to its squad with their role.
- In **Teams & squads**, use the remove button beside a player to hide them from the auction and roster. If they were sold, their winning bid is refunded to their team; unsold or free-assigned players do not change the balance. Removed records are retained for audit history.
- If no team bids, use **Mark player unsold**. Unsold players appear in the overview list and can be exported as `cspl-unsold-players.csv`.
- Choose **Finish auction** when bidding is over. Remaining pending players are marked unsold; afterward, assign any unsold player to a team from the overview dropdown. This adds them to the squad without deducting points.
- Manage active teams from **Teams & squads**: add teams (up to 12), rename them, upload PNG/JPEG/WebP logos, or remove teams. New teams inherit the current starting budget. Removing a team permanently deletes its player records and sale history; at least two teams must remain.
- Open a team dashboard by selecting its card or dashboard standings row. The squad is grouped by playing role and shows the team logo.
- Select a captain and optional vice-captain from that team’s signed players on its dashboard. A team with players must have a captain before leadership can be saved.
- Use **Download squad CSV** on a team dashboard to export its players, roles, leadership assignments and winning bids; post-auction free assignments are labeled accordingly.
- Start a new auction from **Auction setup** to change the number of teams or starting budget. This resets the current auction’s teams, players and sales.

The API is under `server/src`; the React app is under `client/src`.
