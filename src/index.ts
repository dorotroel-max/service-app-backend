import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();
import authRouter from "./routes/auth";
import categoriesRouter from "./routes/categories";
import opportunitiesRouter from "./routes/products";
import hoursRouter from "./routes/transactions";
import usersRouter from "./routes/users";
import volunteersRouter from "./routes/volunteers";
import { ensureTables } from "./migrations";

import approvalsRouter from "./routes/approvals";
import notificationsRouter from "./routes/notifications";
import exportsRouter from "./routes/exports";
const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => res.json({ message: "Community Service Hub API" }));

// ensure tables (creates tables if missing)
ensureTables().catch(err => {
  console.error("Failed to ensure tables:", err);
  process.exit(1);
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/skills", categoriesRouter);
app.use("/api/v1/opportunities", opportunitiesRouter);
app.use("/api/v1/hours", hoursRouter);
app.use("/api/v1/users", usersRouter);
app.use("/api/v1/volunteers", volunteersRouter);

app.use("/api/v1/approvals", approvalsRouter);
app.use("/api/v1/notifications", notificationsRouter);
app.use("/api/v1/exports", exportsRouter);
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});
