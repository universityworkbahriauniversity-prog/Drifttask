const express = require('express');
const auth = require('../middleware/auth');
const Group = require('../models/Group');
const Task = require('../models/Task');
const User = require('../models/User');
const generateInviteCode = require('../utils/generateCode');

const router = express.Router();

// @route   POST /api/groups
// @desc    Create a new group
router.post('/', auth, async (req, res) => {
  try {
    const { name } = req.body;
    
    if (!name) {
      return res.status(400).json({ message: 'Group name is required' });
    }

    const inviteCode = generateInviteCode();

    const group = new Group({
      name,
      inviteCode,
      owner: req.user.userId,
      members: [
        {
          user: req.user.userId,
          role: 'admin',
        },
      ],
    });

    await group.save();

    res.status(201).json({
      id: group._id,
      name: group.name,
      inviteCode: group.inviteCode,
      owner: group.owner,
      members: group.members,
      createdAt: group.createdAt,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/groups
// @desc    Get all groups for logged-in user
router.get('/', auth, async (req, res) => {
  try {
    const groups = await Group.find({
      'members.user': req.user.userId,
    }).populate('members.user', 'name email');

    res.json(groups);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/groups/join
// @desc    Join a group using invite code
router.post('/join', auth, async (req, res) => {
  try {
    const { inviteCode } = req.body;

    if (!inviteCode) {
      return res.status(400).json({ message: 'Invite code is required' });
    }

    const group = await Group.findOne({ inviteCode: inviteCode.toUpperCase() });

    if (!group) {
      return res.status(404).json({ message: 'Invalid invite code' });
    }

    // Check if user is already a member
    const isMember = group.members.some(
      (member) => member.user.toString() === req.user.userId
    );

    if (isMember) {
      return res.status(400).json({ message: 'You are already a member of this group' });
    }

    group.members.push({
      user: req.user.userId,
      role: 'member',
    });

    await group.save();

    res.json({ message: 'Joined group successfully', group });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/groups/:groupId
// @desc    Get single group details
router.get('/:groupId', auth, async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId)
      .populate('members.user', 'name email')
      .populate('owner', 'name email');

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Check if user is a member
    const isMember = group.members.some(
      (member) => member.user._id.toString() === req.user.userId
    );

    if (!isMember) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(group);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/groups/:groupId
// @desc    Delete a group (owner only) - cascades to tasks
router.delete('/:groupId', auth, async (req, res) => {
  try {
    const { groupId } = req.params;
    
    console.log('Delete group request for ID:', groupId);
    
    // Find the group
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }
    
    // Check if user is the owner
    if (group.owner.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Only the group owner can delete this group' });
    }
    
    // Delete all tasks in this group
    const deletedTasks = await Task.deleteMany({ groupId: groupId });
    console.log(`Deleted ${deletedTasks.deletedCount} tasks`);
    
    // Delete the group itself
    await Group.findByIdAndDelete(groupId);
    
    res.json({ 
      message: 'Group and all associated tasks deleted successfully',
      deletedTasksCount: deletedTasks.deletedCount
    });
  } catch (err) {
    console.error('Error deleting group:', err);
    res.status(500).json({ message: 'Server error: ' + err.message });
  }
});

module.exports = router;