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


dotenv.config();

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
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    methods: ["GET", "POST"],
    credentials: true
  }
});

io.on('connection', (socket) => {
  console.log('✅ Client connected:', socket.id);

  // Join a group room
  socket.on('join-group', (groupId) => {
    socket.join(groupId);
    console.log(`Socket ${socket.id} joined room: ${groupId}`);
  });

  // Leave a group room
  socket.on('leave-group', (groupId) => {
    socket.leave(groupId);
    console.log(`Socket ${socket.id} left room: ${groupId}`);
  });

  // Handle code change and broadcast to room
  socket.on('code-change', (data) => {
    const { groupId, taskId, code } = data;
    console.log(`Code change for task ${taskId} in group ${groupId}`);
    // Broadcast to EVERYONE in the room (including sender? Usually exclude self)
    socket.to(groupId).emit('code-update', { taskId, code });
  });

  // Save to database
  socket.on('save-code', async (data) => {
    const { taskId, code, userId } = data;
    try {
      const Task = require('./models/Task');
      const Group = require('./models/Group');
      
      const task = await Task.findById(taskId);
      if (!task) return;
      
      const group = await Group.findById(task.groupId);
      const isMember = group.members.some(m => m.user.toString() === userId);
      if (!isMember) return;
      
      task.code = code;
      task.updatedAt = Date.now();
      await task.save();
      console.log(`💾 Code saved for task ${taskId}`);
    } catch (err) {
      console.error('Save error:', err);
    }
  });

  socket.on('disconnect', () => {
    console.log('❌ Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));