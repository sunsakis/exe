import express from "express";
import cors from "cors";
import routes from "./routes.js";
import { initScheduler } from "./scheduler.js";

const app = express();
const PORT = parseInt(process.env.PORT ?? "3777", 10);

app.use(cors());
app.use(express.json());
app.use("/api", routes);

app.listen(PORT, () => {
  console.log(`[exe] Server running on http://localhost:${PORT}`);
  initScheduler();
});
