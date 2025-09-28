// --- Imports ---
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");

require("dotenv").config();

// --- Main Application Logic ---
async function startServer() {
  let dbPool;
  try {
    // Initialize the database and tables, then get the connection pool
    dbPool = await initializeDatabase();
    console.log("✅ Database and tables are ready.");
  } catch (error) {
    console.error("❌ Failed to initialize database:", error);
    process.exit(1); // Exit if DB setup fails
  }

  const app = express();
  const server = http.createServer(app);
  const corsOptions = {
    origin: process.env.FRONTEND_URL || "http://localhost:5500",
    methods: ["GET", "POST"],
  };
  const io = new Server(server, { cors: corsOptions });

  app.use(cors(corsOptions));
  app.use(express.json());

  const PORT = process.env.PORT || 3001;
  const saltRounds = 10;

  // Authentication Routes
  app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;
    try {
      const hashedPassword = await bcrypt.hash(password, saltRounds);
      const sql =
        "INSERT INTO users (username, email, password) VALUES (?, ?, ?)";
      await dbPool.execute(sql, [username, email, hashedPassword]);
      res.status(201).json({ message: "User created successfully." });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res
          .status(409)
          .json({ message: "User with this email already exists." });
      }
      console.error("Signup Error:", error);
      res.status(500).json({ message: "An error occurred during signup." });
    }
  });

  app.post("/login", async (req, res) => {
    const { email, password } = req.body;
    try {
      const sql = "SELECT * FROM users WHERE email = ?";
      const [users] = await dbPool.execute(sql, [email]);
      if (users.length === 0) {
        return res.status(401).json({ message: "Invalid credentials." });
      }
      const user = users[0];
      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        return res.status(401).json({ message: "Invalid credentials." });
      }
      res
        .status(200)
        .json({ message: "Login successful.", username: user.username });
    } catch (error) {
      console.error("Login Error:", error);
      res.status(500).json({ message: "An error occurred during login." });
    }
  });

  // Real-time Chat Logic
  io.on("connection", (socket) => {
    console.log(`A user connected: ${socket.id}`);

    // Initialize anonymous mode false and store user info on socket.data
    socket.data.anonymousMode = false;

    socket.on("join_room", async ({ username, room }) => {
      socket.join(room);
      socket.data.room = room;
      socket.data.username = username;
      socket.data.anonymousMode = false; // Reset on join or you can track persistent state as needed
      console.log(`${username} joined room: ${room}`);

      try {
        const sql =
          "SELECT username, text, DATE_FORMAT(created_at, '%h:%i %p') as timestamp FROM messages WHERE room = ? ORDER BY created_at ASC";
        const [messages] = await dbPool.execute(sql, [room]);

        // Format messages — note: usernames here are stored as sent, no anonymization for history.
        // You may want to add anonymization logic here if you want historical messages to respect anonymity.
        const formattedMessages = messages.map((msg) => ({
          ...msg,
          user: msg.username,
          socketId: null, // Historical messages won't have socketId mapped reliably
        }));

        socket.emit("load_messages", formattedMessages);
      } catch (error) {
        console.error("Error loading messages:", error);
      }
    });

    // Handle anonymous toggle from client
    socket.on("anonymous_toggle", (isAnonymous) => {
      socket.data.anonymousMode = isAnonymous;

      // Broadcast to others in the room that this user changed anonymous mode
      const displayName = isAnonymous ? "Anonymous" : socket.data.username;

      io.to(socket.data.room).emit("user_anon_update", {
        socketId: socket.id,
        displayName,
      });

      console.log(
        `User ${socket.data.username} (${socket.id}) anonymous mode: ${isAnonymous}`
      );
    });

    // Handle sending message
    socket.on("send_message", async (data) => {
      const { text, room } = data;
      const user = socket.data.anonymousMode
        ? "Anonymous"
        : socket.data.username;

      const sql =
        "INSERT INTO messages (username, text, room) VALUES (?, ?, ?)";
      try {
        await dbPool.execute(sql, [user, text, room]);
        const newMessage = {
          user,
          text,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          socketId: socket.id,
        };
        io.to(room).emit("receive_message", newMessage);
      } catch (error) {
        console.error("Error saving message:", error);
      }
    });

    socket.on("disconnect", () => {
      console.log(`A user disconnected: ${socket.id}`);
      // Optional: you could broadcast that user left and/or clean up state
    });
  });

  // Server Listener
  server.listen(PORT, () => {
    console.log(`🚀 Backend server running on port ${PORT}`);
  });
}

// Database initialization (unchanged)
async function initializeDatabase() {
  const tempConnection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  const dbName = process.env.DB_NAME;
  await tempConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await tempConnection.end();

  const dbPool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  const createUsersTableSQL = `
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(50) NOT NULL,
            email VARCHAR(100) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `;

  const createMessagesTableSQL = `
        CREATE TABLE IF NOT EXISTS messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(50) NOT NULL,
            text TEXT NOT NULL,
            room VARCHAR(100) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `;

  await dbPool.query(createUsersTableSQL);
  await dbPool.query(createMessagesTableSQL);

  return dbPool;
}

// Start the entire application
startServer();
