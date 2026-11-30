const cors = require("cors");
require('dotenv').config();
const express = require("express");
const cookieParser = require("cookie-parser");
const app = express();
const userRoutes = require("./routes/users_routes");

app.use(cookieParser());
app.use(express.json());

app.use(cors({
    origin: `http://localhost:3000`,
    methods: "GET, POST, PUT,PATCH, DELETE",
    allowedHeaders: "Content-Type, Authorization",
    credentials: true,
}));


app.use("/api/welcome", (req, res, next) => {
    res.status(200).json({ msg: "Les cors marchent ! " });
});

app.use("/api/auth", userRoutes);



module.exports = app;