const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dns = require('dns');
const groupRoutes = require('./routes/groups');
const taskRoutes = require('./routes/tasks');
const http = require('http');
const socketIo = require('socket.io');
const uploadRoutes = require('./routes/upload');
const path = require('path');


dotenv.config({ path: path.join(__dirname, '.env') });

// 🔥 ADD THIS BEFORE CONNECTING
dns.setServers(['8.8.8.8', '1.1.1.1']);

const app = express();

// Middleware
app.use(express.json());
app.use(cors());
app.use(helmet());
app.use(rateLimit({ windowMs: 15*60*1000, max: 100 }));

//Routes
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

app.use('/api/groups', groupRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/upload', uploadRoutes);

// Test route
app.get('/', (req, res) => {
  res.send('DriftTask API is running');
});

// MongoDB connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.log('❌', err));




const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: true,
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Make io accessible in routes
app.set('io', io);

io.on('connection', (socket) => {
  console.log('✅ Client connected:', socket.id);

  // Join group room
  socket.on('join-group', (groupId) => {
    socket.join(groupId);

    console.log(
      `✅ ${socket.id} joined ${groupId}`
    );

    console.log(
      'Rooms:',
      [...socket.rooms]
    );
  });

  // Leave group room
  socket.on('leave-group', (groupId) => {
    socket.leave(groupId);

    console.log(
      `Socket ${socket.id} left room: ${groupId}`
    );
  });

  // Typing indicators
  socket.on('typing-start', (data) => {
    socket.to(data.groupId).emit('user-typing', {
      taskId: data.taskId,
      userName: data.userName
    });
  });

  socket.on('typing-stop', (data) => {
    socket.to(data.groupId).emit('user-stop-typing', {
      taskId: data.taskId
    });
  });

  // Real-time code sync
  socket.on('code-change', ({ groupId, taskId, code }) => {
    console.log(
      `Code change for task ${taskId} in group ${groupId}`
    );

    // Send to everyone EXCEPT sender
    socket.to(groupId).emit('code-update', {
      taskId,
      code
    });
  });

  // Save code to DB
  socket.on('save-code', async ({ taskId, code, userId }) => {
    try {
      const Task = require('./models/Task');
      const Group = require('./models/Group');

      const task = await Task.findById(taskId);

      if (!task) return;

      const group = await Group.findById(task.groupId);

      if (!group) return;

      const isMember = group.members.some(
        (m) => m.user.toString() === userId
      );

      if (!isMember) return;

      task.code = code;
      task.updatedAt = Date.now();

      await task.save();

      console.log(
        `💾 Code saved for task ${taskId}`
      );
    } catch (err) {
      console.error('❌ Save error:', err);
    }
  });

  // Real-time task creation
  socket.on('task-created', (data) => {
    socket.to(data.groupId).emit('task-created', { task: data.task });
  });

// Real-time task deletion
  socket.on('task-deleted', (data) => {
    socket.to(data.groupId).emit('task-deleted', { 
      taskId: data.taskId, 
      taskTitle: data.taskTitle 
    });
  });

  // ========== NEW: REAL-TIME FILE UPLOAD ==========
  socket.on('file-uploaded', (data) => {
    console.log(`📎 File uploaded to task ${data.taskId} in group ${data.groupId}`);
    socket.to(data.groupId).emit('new-attachment', {
      taskId: data.taskId,
      attachment: data.attachment
    });
  });

  // ========== NEW: REAL-TIME TASK STATUS UPDATE ==========
  socket.on('task-status-updated', (data) => {
    console.log(`🔄 Task ${data.taskId} status changed to ${data.status} in group ${data.groupId}`);
    socket.to(data.groupId).emit('status-updated', {
      taskId: data.taskId,
      status: data.status
    });
  });

  // ========== NEW: REAL-TIME TASK EDIT ==========
  socket.on('task-updated', (data) => {
    console.log(`✏️ Task ${data.taskId} updated in group ${data.groupId}`);
    socket.to(data.groupId).emit('task-updated-broadcast', {
      taskId: data.taskId,
      updatedData: data.updatedData
    });
  });
  // File deleted event
  socket.on('file-deleted', (data) => {
    console.log(`🗑️ File deleted from task ${data.taskId} in group ${data.groupId}`);
    socket.to(data.groupId).emit('attachment-deleted', {
      taskId: data.taskId,
      attachmentId: data.attachmentId
    });
  });

  socket.on('disconnect', (reason) => {
    console.log(
      `❌ Client disconnected: ${socket.id}`,
      reason
    );
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));