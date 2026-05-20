const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const auth = require('../middleware/auth');
const Task = require('../models/Task');
const Group = require('../models/Group');

const router = express.Router();

// Configure Cloudinary
cloudinary.config({
  cloud_name: 'dz32n9mqi',
  api_key: '777585788947572',
  api_secret: 'YQ3krjwvYxGt1Vhp97QBorUlxfk',
});

// Configure multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

// @route   POST /api/upload/:taskId
router.post('/:taskId', auth, upload.single('file'), async (req, res) => {
  try {
    const { taskId } = req.params;
    
    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const group = await Group.findById(task.groupId);
    const isMember = group.members.some(m => m.user.toString() === req.user.userId);
    
    if (!isMember) {
      return res.status(403).json({ error: 'Not a member of this group' });
    }
    
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const originalName = req.file.originalname;
    const fileExtension = originalName.split('.').pop().toLowerCase();
    
    // Determine resource type
    let resourceType = 'auto';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(fileExtension)) {
      resourceType = 'image';
    } else if (fileExtension === 'pdf') {
      resourceType = 'image';
    } else {
      resourceType = 'raw';
    }
    
    console.log(`Uploading ${originalName} as ${resourceType} type`);
    
    // Upload to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { 
          folder: `drifttask/tasks/${taskId}`,
          resource_type: resourceType,
          public_id: `${Date.now()}_${originalName.replace(/[^a-zA-Z0-9.-]/g, '_')}`,
          use_filename: true,
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer);
    });
    
    // For raw files, construct a download URL that preserves extension
    let downloadUrl = result.secure_url;
    if (resourceType === 'raw' && !downloadUrl.endsWith(`.${fileExtension}`)) {
      downloadUrl = `${result.secure_url}.${fileExtension}`;
    }
    
    // Add attachment to task
    task.attachments = task.attachments || [];
    const newAttachment = {
      filename: originalName,
      url: downloadUrl,
      publicId: result.public_id,
      uploadedAt: new Date(),
    };
    task.attachments.push(newAttachment);
    
    await task.save();
    
    // Emit real-time file upload event (ONLY ONCE)
    const io = req.app.get('io');
    if (io) {
      io.to(task.groupId.toString()).emit('new-attachment', {
        taskId: taskId,
        attachment: newAttachment
      });
    }
    
    res.json({ 
      message: 'File uploaded successfully', 
      attachment: newAttachment 
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

// @route   DELETE /api/upload/:taskId/:attachmentId
router.delete('/:taskId/:attachmentId', auth, async (req, res) => {
  try {
    const { taskId, attachmentId } = req.params;
    
    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const group = await Group.findById(task.groupId);
    const isAdmin = group.members.find(m => m.user.toString() === req.user.userId)?.role === 'admin';
    
    if (!isAdmin) {
      return res.status(403).json({ error: 'Only admin can delete attachments' });
    }
    
    const attachment = task.attachments.id(attachmentId);
    if (attachment) {
      try {
        await cloudinary.uploader.destroy(attachment.publicId, { resource_type: 'raw' });
      } catch (err) {
        await cloudinary.uploader.destroy(attachment.publicId);
      }
      attachment.deleteOne();
      await task.save();
      
      // NEW: Emit real-time file deletion event
      const io = req.app.get('io');
      if (io) {
        io.to(task.groupId.toString()).emit('attachment-deleted', {
          taskId: taskId,
          attachmentId: attachmentId
        });
      }
    }
    
    res.json({ message: 'Attachment deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;