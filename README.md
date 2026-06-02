STEPS
1. Make sure you are in the Smart-Waste-Monitoring-System root directory.
2. Install all dependencies: "Run npm run install-all"
3. Set up environment variables: Go to the backend/ folder, copy .env.example into a new file named .env, and fill in 
the required keys.
4. Start the project: Go back to the root directory and run "npm run dev"
5. Done!

Notes:
1. From the root directory, npm run dev will spin up both the backend and frontend concurrently in a single terminal 
window.

2. You can still run the backend and frontend servers completely separately by navigating into their respective folders 
(cd backend or cd frontend) and running npm run dev.

3. The backend uses nodemon to automatically restart whenever you save changes. If you want to run the backend without 
automatic restarts, open a terminal in the backend/ folder and run "npm run dev:once".