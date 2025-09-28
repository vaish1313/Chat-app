document.addEventListener("DOMContentLoaded", () => {
  const backendUrl = "http://localhost:3001";

  // Safely select all required DOM elements
  const getEl = (id) => {
    const el = document.getElementById(id);
    if (!el) {
      console.error(`Missing element: ${id}`);
    }
    return el;
  };
  const qSel = (sel) => {
    const el = document.querySelector(sel);
    if (!el) {
      console.error(`Missing selector: ${sel}`);
    }
    return el;
  };

  const authView = getEl("auth-view"),
    chatView = getEl("chat-view"),
    loginForm = getEl("login-form"),
    signupForm = getEl("signup-form"),
    chatMessagesContainer = qSel(".chat-messages"),
    messageInputForm = qSel(".chat-input-area"),
    messageInput = messageInputForm
      ? messageInputForm.querySelector("input")
      : null,
    incognitoToggle = getEl("incognito-toggle"),
    loginContainer = getEl("login-form-container"),
    signupContainer = getEl("signup-form-container"),
    showSignupBtn = getEl("show-signup"),
    showLoginBtn = getEl("show-login");

  if (
    !authView ||
    !chatView ||
    !loginForm ||
    !signupForm ||
    !chatMessagesContainer ||
    !messageInputForm ||
    !messageInput ||
    !incognitoToggle ||
    !loginContainer ||
    !signupContainer ||
    !showSignupBtn ||
    !showLoginBtn
  ) {
    return; // Stop script if missing required HTML
  }

  let currentUser = null;
  const currentRoom = "Fun Friday Group";
  let socket;
  let isAnonymousMode = false;
  let currentSocketId = null; // Track own socket id to classify outgoing messages

  // Escape HTML for all dynamic user content
  function escapeHTML(str) {
    return str
      ? str.replace(
          /[&<>"']/g,
          (c) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            }[c])
        )
      : "";
  }

  // --- AUTH ---
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const email = event.target.elements.email.value;
      const password = event.target.elements.password.value;
      const response = await fetch(`${backendUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);

      currentUser = data.username;
      loginForm.reset();
      showChatView();
    } catch (error) {
      alert(`Login failed: ${error.message}`);
      console.error(error);
    }
  });

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const username = event.target.elements.username.value;
      const email = event.target.elements.email.value;
      const password = event.target.elements.password.value;
      const response = await fetch(`${backendUrl}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);

      alert("Signup successful! Please log in.");
      signupForm.reset();
      showLoginOnly();
    } catch (error) {
      alert(`Signup failed: ${error.message}`);
      console.error(error);
    }
  });

  // --- CHAT ---
  messageInputForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = messageInput.value.trim();
    if (text && currentUser && currentRoom && socket) {
      socket.emit("send_message", {
        user: currentUser,
        text: text,
        room: currentRoom,
      });
      messageInput.value = "";
    }
  });

  function renderMessage(message, isHistory = false) {
    const messageElement = document.createElement("div");

    // Determine outgoing versus incoming using socket ID
    const isOutgoing =
      (socket && message.socketId && message.socketId === currentSocketId) ||
      (!message.socketId && message.user === currentUser);

    const messageType = isOutgoing ? "outgoing" : "incoming";
    messageElement.classList.add("message", messageType);

    const displayName = escapeHTML(message.user);

    let messageHTML = "";
    if (messageType === "incoming") {
      messageHTML += `<img src="https://i.pravatar.cc/150?u=${escapeHTML(
        message.user
      )}" alt="Avatar" class="avatar">`;
    }
    messageHTML += `
      <div class="message-body">
        <span class="sender-name" data-original-name="${escapeHTML(
          message.user
        )}" data-socket-id="${escapeHTML(
      message.socketId || ""
    )}">${displayName}</span>
        <div class="message-content"><p>${escapeHTML(message.text)}</p></div>
        <div class="timestamp">${escapeHTML(message.timestamp)}</div>
      </div>`;

    messageElement.innerHTML = messageHTML;
    chatMessagesContainer.appendChild(messageElement);

    if (!isHistory) {
      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }
  }

  function renderSystemMessage() {
    const el = document.createElement("div");
    el.classList.add("system-message");
    el.innerHTML = `<span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg> Now you're appearing as Anonymous!</span>`;
    chatMessagesContainer.appendChild(el);
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
  }

  incognitoToggle.addEventListener("click", () => {
    isAnonymousMode = !isAnonymousMode;
    if (isAnonymousMode) renderSystemMessage();

    if (socket) {
      socket.emit("anonymous_toggle", isAnonymousMode);
    }
  });

  // --- VIEW + SOCKET ---
  function showChatView() {
    authView.classList.add("hidden");
    chatView.classList.remove("hidden");
    try {
      if (typeof io === "undefined")
        throw new Error("Socket.io client not loaded.");

      socket = io(backendUrl);

      socket.on("connect", () => {
        currentSocketId = socket.id; // Store socket id for outgoing message detection
        socket.emit("join_room", { username: currentUser, room: currentRoom });
      });

      socket.on("load_messages", (messages) => {
        chatMessagesContainer.innerHTML = "";
        messages.forEach((msg) => renderMessage(msg, true));
        chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
      });

      socket.on("receive_message", (message) => renderMessage(message));

      socket.on("user_anon_update", ({ socketId, displayName }) => {
        document.querySelectorAll(".message").forEach((msgElem) => {
          const senderNameSpan = msgElem.querySelector(".sender-name");
          if (!senderNameSpan) return;
          if (senderNameSpan.dataset.socketId === socketId) {
            senderNameSpan.textContent = displayName;
          }
        });
      });

      socket.on("error", (err) =>
        alert(`Socket error: ${err.message || "An issue occurred."}`)
      );
      socket.on("disconnect", () => console.warn("Socket disconnected."));
    } catch (err) {
      alert("Failed to connect to chat.");
      console.error(err);
    }
  }

  function showLoginOnly() {
    signupContainer.style.display = "none";
    loginContainer.style.display = "block";
  }
  showSignupBtn.addEventListener("click", (e) => {
    e.preventDefault();
    loginContainer.style.display = "none";
    signupContainer.style.display = "block";
  });
  showLoginBtn.addEventListener("click", (e) => {
    e.preventDefault();
    showLoginOnly();
  });
});
