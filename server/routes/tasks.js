const express = require('express');
const auth = require('../middleware/auth');
const Task = require('../models/Task');
const Group = require('../models/Group');

const router = express.Router();

// ===== TEST ROUTE =====
router.get('/test', auth, (req, res) => {
  res.json({ message: 'Tasks route is working!', userId: req.user.userId });
});

// ===== CREATE TASK =====
router.post('/', auth, async (req, res) => {
  console.log('📥 Received task data:', req.body);
  
  try {
    const { title, description, groupId, assignedTo, priority, dueDate } = req.body;
    
    console.log('📝 Extracted:', { title, groupId, priority, dueDate });
    
    if (!title || !groupId) {
      return res.status(400).json({ error: 'Title and groupId are required' });
    }
    
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    
    // Get member object to check role
    const member = group.members.find(
      (m) => m.user.toString() === req.user.userId
    );
    
    if (!member) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }
    
    // NEW: ONLY ADMIN CAN CREATE TASKS
    const isAdmin = member.role === 'admin';
    if (!isAdmin) {
      return res.status(403).json({ 
        error: 'Only group admin can create tasks' 
      });
    }
    
    // Check if assigning to someone – only Admin can assign (already admin, so this is fine)
    if (assignedTo && assignedTo !== '') {
      const isAssignedToMember = group.members.some(
        (m) => m.user.toString() === assignedTo
      );
      
      if (!isAssignedToMember) {
        return res.status(400).json({ error: 'Assigned user is not a member of this group' });
      }
    }
    
    const task = new Task({
      title,
      description: description || '',
      groupId,
      assignedTo: assignedTo || null,
      createdBy: req.user.userId,
      status: 'todo',
      priority: priority || 'medium',
      dueDate: dueDate || null,
    });
    
    await task.save();
    
    console.log('✅ Task saved with priority:', task.priority, 'dueDate:', task.dueDate);
    
    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email');
    
    res.status(201).json(populatedTask);
  } catch (err) {
    console.error('❌ Error creating task:', err);
    res.status(500).json({ error: err.message });
  }
});

// ===== GET ALL TASKS IN A GROUP =====
// ===== GET ALL TASKS IN A GROUP =====
router.get('/group/:groupId', auth, async (req, res) => {
  try {
    const { groupId } = req.params;
    
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    
    const isMember = group.members.some(
      (member) => member.user.toString() === req.user.userId
    );
    
    if (!isMember) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    // FIX: ALL members see ALL tasks (no filtering by assignedTo)
    const tasks = await Task.find({ groupId })
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });
    
    res.json(tasks);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== UPDATE TASK =====
router.put('/:taskId', auth, async (req, res) => {
  try {
    const { title, description, assignedTo, status, priority, dueDate } = req.body;
    
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const group = await Group.findById(task.groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    
    // NEW: Get member object to check role
    const member = group.members.find(
      (m) => m.user.toString() === req.user.userId
    );
    
    if (!member) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }
    
    const isAdmin = member.role === 'admin';
    const isCreator = task.createdBy.toString() === req.user.userId;
    
    // NEW: Check permission for assignedTo change
    if (assignedTo !== undefined && assignedTo !== task.assignedTo?.toString()) {
      if (!isAdmin) {
        return res.status(403).json({ 
          error: 'Only group admin can reassign tasks' 
        });
      }
      
      // NEW: Verify new assignee is a member
      if (assignedTo) {
        const isAssignedToMember = group.members.some(
          (m) => m.user.toString() === assignedTo
        );
        if (!isAssignedToMember) {
          return res.status(400).json({ error: 'Assigned user is not a member of this group' });
        }
      }
    }
    
    // NEW: Regular members can only update status of tasks they didn't create
    if (!isAdmin && !isCreator) {
      // Allow only status update for non-creator members
      if (title !== undefined || description !== undefined || 
          assignedTo !== undefined || priority !== undefined || 
          dueDate !== undefined) {
        return res.status(403).json({ 
          error: 'You can only change the status of tasks you didn\'t create' 
        });
      }
    }
    
    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (assignedTo !== undefined) task.assignedTo = assignedTo;
    if (status !== undefined) task.status = status;
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate;
    
    task.updatedAt = Date.now();
    await task.save();
    
    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== DELETE TASK =====
router.delete('/:taskId', auth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const group = await Group.findById(task.groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }
    
    const isMember = group.members.some(
      (member) => member.user.toString() === req.user.userId
    );
    
    if (!isMember) {
      return res.status(403).json({ error: 'You are not a member of this group' });
    }
    
    await Task.findByIdAndDelete(req.params.taskId);
    res.json({ message: 'Task deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;