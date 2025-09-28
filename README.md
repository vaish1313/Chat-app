# Real-Time Anonymous Chat Application

A real-time chat application built with Node.js, Express, Socket.io, and MySQL, featuring user authentication and a global anonymous toggle to appear anonymous to all chat participants.

## Features

* User signup and login with secure password hashing (bcrypt)
* Real-time chat using WebSockets (Socket.io)
* Persistent chat messages stored in MySQL
* Global Anonymous Toggle: users can toggle anonymity globally, and their messages appear as from "Anonymous" to all participants
* Multi-room support (configurable)
* Cross-Origin Resource Sharing (CORS) enabled for frontend-backend communication

## Tech Stack

* Backend: Node.js, Express, Socket.io, MySQL (mysql2/promise), bcrypt
* Frontend: Vanilla JavaScript , HTML , CSS with Socket.io client 

## Installation & Setup

1. **Clone the Repository**

```bash
git clone https://github.com/vaish1313/Chat-app
cd backend
```

2. **Install Backend Dependencies**

```bash
npm install
```

3. **Create `.env` File**

Add a `.env` file in your backend root with:

```
DB_HOST=<your-mysql-host>
DB_USER=<your-mysql-user>
DB_PASSWORD=<your-mysql-password>
DB_NAME=chat-app
FRONTEND_URL=<your-frontend-url>  # e.g. http://localhost:3000 or https://yourfrontend.com
PORT=3001
```

4. **Run Backend Server**

```bash
node server.js
```

## Usage

* Open the frontend application in a browser.
* Signup a new user or login.
* Join the chat room.
* Send messages in real-time.
* Toggle "Anonymous" mode to appear anonymous to others instantly.

## Code Overview

### Backend

* **server.js**: Main server with Express API routes for signup/login and Socket.io for real-time chat.
* **Database**: Automatically creates `users` and `messages` tables.
* Manages anonymous mode per connected socket.

### Frontend

* Connects to backend via Socket.io client.
* Handles login/signup forms.
* Shows real-time chat with anonymous toggle.
* Uses socket IDs to maintain outgoing/incoming message alignment even when anonymous.

## Environment Variables

| Variable     | Description                  |
| ------------ | ---------------------------- |
| DB_HOST      | MySQL host                   |
| DB_USER      | MySQL user                   |
| DB_PASSWORD  | MySQL password               |
| DB_NAME      | Database name                |
| FRONTEND_URL | Frontend origin URL for CORS |
| PORT         | Backend port                 |
