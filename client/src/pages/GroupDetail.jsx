import React, { useState, useEffect, useContext, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../services/api";
import toast from "react-hot-toast";
import { AuthContext } from "../context/AuthContext";
import { useSocket } from '../context/SocketContext';
import ConfirmModal from '../components/ConfirmModal';
import EditTaskModal from '../components/EditTaskModal';  

const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    assignedTo: "",
    priority: "medium",
    dueDate: "",
  });
  const [loading, setLoading] = useState(true);
  const { user } = useContext(AuthContext);
  const socket = useSocket();
  const [localCodes, setLocalCodes] = useState({});
  const saveTimeouts = useRef({});
  const [isAdmin, setIsAdmin] = useState(false);

  // For edit task modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState(null);

  // For typing indicator
  const [typingUsers, setTypingUsers] = useState({});
  const typingTimeoutRef = useRef({});

  // For status filter
  const [statusFilter, setStatusFilter] = useState('all');

  // For file deletion modal (reusing ConfirmModal)
  const [fileDeleteModalOpen, setFileDeleteModalOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState(null);
  const [currentTaskForFile, setCurrentTaskForFile] = useState(null);

  useEffect(() => {
    fetchGroupDetails();
    fetchTasks();
  }, [groupId]);

  useEffect(() => {
    if (group && user) {
      const currentMember = group.members.find((m) => m.user._id === user.id);
      setIsAdmin(currentMember?.role === "admin");
    }
  }, [group, user]);

  // Join/Rejoin group when socket or groupId changes
  useEffect(() => {
    if (!socket || !groupId) return;

    const joinGroup = () => {
      console.log('Joining group:', groupId);
      socket.emit('join-group', groupId);
    };

    if (socket.connected) {
      joinGroup();
    } else {
      socket.on('connect', joinGroup);
      return () => socket.off('connect', joinGroup);
    }

    const handleReconnect = () => {
      console.log('Reconnecting to group:', groupId);
      setTimeout(() => {
        socket.emit('join-group', groupId);
      }, 100);
    };
  
    socket.on('reconnect', handleReconnect);

    return () => {
      socket.emit('leave-group', groupId);
      socket.off('reconnect', handleReconnect);
    };
  }, [socket, groupId]);

  // Listen for code updates
  useEffect(() => {
    if (!socket) return;
    const handleCodeUpdate = ({ taskId, code }) => {
      setLocalCodes(prev => ({ ...prev, [taskId]: code }));
      setTasks(prevTasks => prevTasks.map(t => t._id === taskId ? { ...t, code } : t));
    };
    socket.on('code-update', handleCodeUpdate);
    return () => socket.off('code-update', handleCodeUpdate);
  }, [socket]);

  // Listen for typing indicators
  useEffect(() => {
    if (!socket) return;

    const handleUserTyping = ({ taskId, userName }) => {
      setTypingUsers(prev => ({ ...prev, [taskId]: userName }));
    };

    const handleUserStopTyping = ({ taskId }) => {
      setTypingUsers(prev => {
        const newState = { ...prev };
        delete newState[taskId];
        return newState;
      });
    };

    socket.on('user-typing', handleUserTyping);
    socket.on('user-stop-typing', handleUserStopTyping);

    return () => {
      socket.off('user-typing', handleUserTyping);
      socket.off('user-stop-typing', handleUserStopTyping);
    };
  }, [socket]);

  // Listen for real-time file uploads
  useEffect(() => {
    if (!socket) return;
    
    const handleNewAttachment = ({ taskId, attachment }) => {
      console.log('New attachment received:', taskId, attachment);
      setTasks(prevTasks => prevTasks.map(task => 
        task._id === taskId 
          ? { ...task, attachments: [...(task.attachments || []), attachment] }
          : task
      ));
      toast.success(`New file uploaded to task`);
    };
    
    socket.on('new-attachment', handleNewAttachment);
    
    return () => {
      socket.off('new-attachment', handleNewAttachment);
    };
  }, [socket]);

  // Listen for real-time task status updates
  useEffect(() => {
    if (!socket) return;
    
    const handleStatusUpdate = ({ taskId, status }) => {
      console.log('Status update received:', taskId, status);
      setTasks(prevTasks => prevTasks.map(task => 
        task._id === taskId ? { ...task, status: status } : task
      ));
    };
    
    socket.on('status-updated', handleStatusUpdate);
    
    return () => {
      socket.off('status-updated', handleStatusUpdate);
    };
  }, [socket]);

  // Listen for real-time task edits
  useEffect(() => {
    if (!socket) return;
    
    const handleTaskUpdate = ({ taskId, updatedData }) => {
      console.log('Task update received:', taskId, updatedData);
      setTasks(prevTasks => prevTasks.map(task => 
        task._id === taskId ? { ...task, ...updatedData } : task
      ));
    };
    
    socket.on('task-updated-broadcast', handleTaskUpdate);
    
    return () => {
      socket.off('task-updated-broadcast', handleTaskUpdate);
    };
  }, [socket]);

  // Listen for real-time file deletions
  useEffect(() => {
    if (!socket) return;
    
    const handleAttachmentDeleted = ({ taskId, attachmentId }) => {
      console.log('Attachment deleted:', taskId, attachmentId);
      setTasks(prevTasks => prevTasks.map(task => 
        task._id === taskId 
          ? { ...task, attachments: task.attachments.filter(att => att._id !== attachmentId) }
          : task
      ));
      toast.info('A file was deleted from this task');
    };
    
    socket.on('attachment-deleted', handleAttachmentDeleted);
    
    return () => {
      socket.off('attachment-deleted', handleAttachmentDeleted);
    };
  }, [socket]);

  // NEW: Listen for real-time task creation
  useEffect(() => {
    if (!socket) return;
    
    const handleNewTask = ({ task }) => {
      console.log('New task created:', task);
      setTasks(prevTasks => [task, ...prevTasks]);
      toast.success(`New task "${task.title}" created`);
    };
    
    socket.on('task-created', handleNewTask);
    
    return () => {
      socket.off('task-created', handleNewTask);
    };
  }, [socket]);

  // NEW: Listen for real-time task deletion
  useEffect(() => {
    if (!socket) return;
    
    const handleTaskDeleted = ({ taskId, taskTitle }) => {
      console.log('Task deleted:', taskId, taskTitle);
      setTasks(prevTasks => prevTasks.filter(task => task._id !== taskId));
      toast.info(`Task "${taskTitle}" was deleted`);
    };
    
    socket.on('task-deleted', handleTaskDeleted);
    
    return () => {
      socket.off('task-deleted', handleTaskDeleted);
    };
  }, [socket]);

  useEffect(() => {
    const codes = {};
    tasks.forEach(task => { codes[task._id] = task.code || ''; });
    setLocalCodes(codes);
  }, [tasks]);

  // Filter tasks based on status
  const filteredTasks = tasks.filter(task => {
    if (statusFilter === 'all') return true;
    return task.status === statusFilter;
  });

  const fetchGroupDetails = async () => {
    try {
      const res = await API.get(`/groups/${groupId}`);
      setGroup(res.data);
      setMembers(res.data.members);
    } catch (err) {
      toast.error("Failed to load group details");
      navigate("/dashboard");
    }
  };

  const fetchTasks = async () => {
    try {
      const res = await API.get(`/tasks/group/${groupId}`);
      setTasks(res.data);
    } catch (err) {
      toast.error("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  // UPDATED: handleCreateTask with real-time socket emit
  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) {
      toast.error("Task title is required");
      return;
    }
    if (newTask.dueDate) {
      const selectedDate = new Date(newTask.dueDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selectedDate < today) {
        toast.error("Due date cannot be before today");
        return;
      }
    }
    try {
      const res = await API.post("/tasks", {
        title: newTask.title,
        description: newTask.description,
        groupId,
        assignedTo: newTask.assignedTo || null,
        priority: newTask.priority,
        dueDate: newTask.dueDate || null,
      });
      setTasks([res.data, ...tasks]);
      
      // Emit real-time task creation
      if (socket) {
        socket.emit('task-created', { 
          groupId, 
          task: res.data 
        });
      }
      
      setShowCreateForm(false);
      setNewTask({ title: "", description: "", assignedTo: "", priority: "medium", dueDate: "" });
      toast.success("Task created");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to create task");
    }
  };

  // updateTaskStatus with real-time socket emit
  const updateTaskStatus = async (taskId, currentStatus) => {
    let newStatus;
    if (currentStatus === "todo") newStatus = "in-progress";
    else if (currentStatus === "in-progress") newStatus = "done";
    else return;
    try {
      await API.put(`/tasks/${taskId}`, { status: newStatus });
      setTasks(tasks.map(task => task._id === taskId ? { ...task, status: newStatus } : task));
      
      // Emit real-time status update
      if (socket) {
        socket.emit('task-status-updated', { 
          groupId, 
          taskId, 
          status: newStatus 
        });
      }
      
      toast.success("Task updated");
    } catch (err) {
      toast.error("Failed to update task");
    }
  };

  // handleEditTask with real-time socket emit
  const handleEditTask = async (updatedData) => {
    try {
      const res = await API.put(`/tasks/${taskToEdit._id}`, updatedData);
      setTasks(tasks.map(t => t._id === taskToEdit._id ? res.data : t));
      
      // Emit real-time task update
      if (socket) {
        socket.emit('task-updated', { 
          groupId, 
          taskId: taskToEdit._id, 
          updatedData: res.data 
        });
      }
      
      toast.success('Task updated');
      setEditModalOpen(false);
      setTaskToEdit(null);
    } catch (err) {
      toast.error('Failed to update task');
    }
  };

  // UPDATED: confirmDeleteTask with real-time socket emit
  const confirmDeleteTask = async () => {
    if (taskToDelete) {
      try {
        await API.delete(`/tasks/${taskToDelete._id}`);
        setTasks(tasks.filter(task => task._id !== taskToDelete._id));
        
        // Emit real-time task deletion
        if (socket) {
          socket.emit('task-deleted', { 
            groupId, 
            taskId: taskToDelete._id,
            taskTitle: taskToDelete.title
          });
        }
        
        toast.success("Task deleted");
      } catch (err) {
        toast.error("Failed to delete task");
      }
    }
    setModalOpen(false);
    setTaskToDelete(null);
  };

  // NEW: Confirm file deletion using existing ConfirmModal
  const confirmFileDelete = async () => {
    if (fileToDelete && currentTaskForFile) {
      try {
        await API.delete(`/upload/${currentTaskForFile._id}/${fileToDelete._id}`);
        
        // Update local state
        setTasks(prevTasks => prevTasks.map(t => 
          t._id === currentTaskForFile._id 
            ? { ...t, attachments: t.attachments.filter(a => a._id !== fileToDelete._id) }
            : t
        ));
        
        // Emit real-time deletion event
        if (socket) {
          socket.emit('file-deleted', {
            groupId,
            taskId: currentTaskForFile._id,
            attachmentId: fileToDelete._id
          });
        }
        
        toast.success('Attachment deleted');
      } catch (err) {
        toast.error('Failed to delete attachment');
      }
    }
    setFileDeleteModalOpen(false);
    setFileToDelete(null);
    setCurrentTaskForFile(null);
  };

  // handleCodeChange with typing indicators
  const handleCodeChange = (taskId, newCode) => {
    setLocalCodes(prev => ({ ...prev, [taskId]: newCode }));
    setTasks(prevTasks => prevTasks.map(t => t._id === taskId ? { ...t, code: newCode } : t));
    
    // Emit typing start
    if (socket && !typingTimeoutRef.current[taskId]) {
      socket.emit('typing-start', { groupId, taskId, userName: user.name });
    }
    
    if (typingTimeoutRef.current[taskId]) {
      clearTimeout(typingTimeoutRef.current[taskId]);
    }
    
    typingTimeoutRef.current[taskId] = setTimeout(() => {
      if (socket) {
        socket.emit('typing-stop', { groupId, taskId });
      }
      delete typingTimeoutRef.current[taskId];
    }, 1000);
    
    if (socket) {
      socket.emit('code-change', { groupId, taskId, code: newCode });
    }
    
    if (saveTimeouts.current[taskId]) clearTimeout(saveTimeouts.current[taskId]);
    saveTimeouts.current[taskId] = setTimeout(() => {
      if (socket) {
        socket.emit('save-code', { taskId, code: newCode, userId: user.id });
      }
    }, 1000);
  };

  const handleDeleteClick = (task) => {
    setTaskToDelete(task);
    setModalOpen(true);
  };

  const getStatusButton = (status) => {
    switch (status) {
      case "todo":
        return { text: "To Do", class: "status-todo" };
      case "in-progress":
        return { text: "In Progress", class: "status-progress" };
      case "done":
        return { text: "Done", class: "status-done" };
      default:
        return { text: "To Do", class: "status-todo" };
    }
  };

  if (loading) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading...</div>;
  if (!group) return null;

  const copyToClipboard = (code) => {
    navigator.clipboard.writeText(code);
    toast.success('Copied to clipboard!');
  };

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* Task Delete Modal */}
      <ConfirmModal
       isOpen={modalOpen}
       onClose={() => setModalOpen(false)}
       onConfirm={confirmDeleteTask}
       title="Delete Task?"
       message={`Are you sure you want to delete "${taskToDelete?.title}"? This action cannot be undone.`}
       confirmText="Delete Task"
       cancelText="Cancel"
      />

      {/* File Delete Modal (Reusing ConfirmModal) */}
      <ConfirmModal
        isOpen={fileDeleteModalOpen}
        onClose={() => {
          setFileDeleteModalOpen(false);
          setFileToDelete(null);
          setCurrentTaskForFile(null);
        }}
        onConfirm={confirmFileDelete}
        title="Delete File?"
        message={`Are you sure you want to delete "${fileToDelete?.filename}"? This action cannot be undone.`}
        confirmText="Delete File"
        cancelText="Cancel"
      />

      <EditTaskModal
        isOpen={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setTaskToEdit(null);
        }}
        task={taskToEdit}
        members={members}
        onSave={handleEditTask}
      />

      {/* Navbar */}
      <div className="navbar">
        <h1 style={{ fontSize: '28px', fontWeight: 'bold' }} className="gradient-text">DriftTask</h1>
        <button onClick={() => navigate("/dashboard")} className="btn-primary" style={{ padding: '8px 20px' }}>
          ← Dashboard
        </button>
      </div>

      <div className="container-modern">
        {/* Group Header */}
        <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <h1 style={{ fontSize: '28px', fontWeight: 'bold', color: '#1e293b', marginBottom: '8px' }}>{group.name}</h1>
              <p style={{ color: '#64748b' }}>
                Invite Code: <strong style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '4px 10px', borderRadius: '8px' }}>{group.inviteCode}</strong>
              </p>
              {!isAdmin && (
                <p style={{ color: '#f39c12', fontSize: '14px', marginTop: '8px' }}>
                  ℹ️ You are a member. Only admin can create tasks.
                </p>
              )}
            </div>
            {isAdmin && (
              <button onClick={() => setShowCreateForm(!showCreateForm)} className="btn-primary">
                + New Task
              </button>
            )}
          </div>
        </div>

        {/* Create Task Form */}
        {isAdmin && showCreateForm && (
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <h3 style={{ fontSize: '18px', marginBottom: '16px', color: '#1e293b' }}>Create New Task</h3>
            <form onSubmit={handleCreateTask}>
              <div style={{ marginBottom: '16px' }}>
                <input
                  type="text"
                  placeholder="Task Title *"
                  className="input-modern"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  required
                />
              </div>
              <div style={{ marginBottom: '16px' }}>
                <textarea
                  placeholder="Description (optional)"
                  rows="2"
                  className="input-modern"
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
                <select
                  className="input-modern"
                  style={{ width: 'auto', minWidth: '150px' }}
                  value={newTask.assignedTo}
                  onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {members.map(m => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
                </select>
                <select
                  className="input-modern"
                  style={{ width: 'auto', minWidth: '150px' }}
                  value={newTask.priority}
                  onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
                <input
                  type="date"
                  className="input-modern"
                  style={{ width: 'auto' }}
                  value={newTask.dueDate}
                  onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" className="btn-success">Create Task</button>
                <button type="button" onClick={() => setShowCreateForm(false)} className="btn-danger">Cancel</button>
              </div>
            </form>
          </div>
        )}

        {/* Tasks Section with Status Filter */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: '600', color: '#1e293b' }}>Tasks</h2>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setStatusFilter('all')}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '12px',
                backgroundColor: statusFilter === 'all' ? '#4361ee' : '#e2e8f0',
                color: statusFilter === 'all' ? 'white' : '#475569'
              }}
            >
              All ({tasks.length})
            </button>
            <button
              onClick={() => setStatusFilter('todo')}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '12px',
                backgroundColor: statusFilter === 'todo' ? '#ef233c' : '#e2e8f0',
                color: statusFilter === 'todo' ? 'white' : '#475569'
              }}
            >
              To Do ({tasks.filter(t => t.status === 'todo').length})
            </button>
            <button
              onClick={() => setStatusFilter('in-progress')}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '12px',
                backgroundColor: statusFilter === 'in-progress' ? '#f39c12' : '#e2e8f0',
                color: statusFilter === 'in-progress' ? 'white' : '#475569'
              }}
            >
              In Progress ({tasks.filter(t => t.status === 'in-progress').length})
            </button>
            <button
              onClick={() => setStatusFilter('done')}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '12px',
                backgroundColor: statusFilter === 'done' ? '#2ecc71' : '#e2e8f0',
                color: statusFilter === 'done' ? 'white' : '#475569'
              }}
            >
              Done ({tasks.filter(t => t.status === 'done').length})
            </button>
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="card" style={{ padding: '60px', textAlign: 'center' }}>
            <p style={{ color: '#64748b', marginBottom: '8px' }}>
              {statusFilter !== 'all' 
                ? `No tasks with status "${statusFilter === 'in-progress' ? 'In Progress' : statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}" yet.` 
                : (isAdmin ? "No tasks yet. Create one!" : "No tasks have been assigned to you yet.")}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {filteredTasks.map((task) => {
              const statusBtn = getStatusButton(task.status);
              return (
                <div key={task._id} className="card" style={{ padding: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b', marginBottom: '8px' }}>{task.title}</h3>
                      <p style={{ color: '#64748b', marginBottom: '12px', fontSize: '14px' }}>{task.description || "No description"}</p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginBottom: '16px', fontSize: '13px', color: '#475569' }}>
                        <span>Priority: <strong style={{ 
                          color: task.priority === 'high' ? '#ef233c' : task.priority === 'medium' ? '#f39c12' : '#2ecc71'
                        }}>{task.priority?.charAt(0).toUpperCase() + task.priority?.slice(1)}</strong></span>
                        {task.assignedTo && <span>Assigned to: <strong>{task.assignedTo.name}</strong></span>}
                        <span>Created: {new Date(task.createdAt).toLocaleDateString()}</span>
                        {task.dueDate && <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>}
                      </div>
                      
                      {/* Code Textarea with Copy Button and Typing Indicator */}
                      <div style={{ width: '100%', marginTop: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <label style={{ fontSize: '13px', fontWeight: '500', color: '#475569' }}>
                            📝 Code / Notes (real‑time collaboration):
                          </label>
                          <button
                            onClick={() => copyToClipboard(localCodes[task._id] || '')}
                            style={{
                              padding: '4px 12px',
                              backgroundColor: '#4361ee',
                              color: 'white',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            📋 Copy
                          </button>
                        </div>
                        
                        {/* Typing Indicator */}
                        {typingUsers[task._id] && (
                          <div style={{ 
                            fontSize: '11px', 
                            color: '#f39c12', 
                            marginBottom: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            <span>✏️</span> {typingUsers[task._id]} is typing...
                          </div>
                        )}
                        
                        <textarea
                          rows="4"
                          style={{
                            width: '100%',
                            padding: '12px',
                            border: '2px solid #e2e8f0',
                            borderRadius: '12px',
                            fontFamily: 'monospace',
                            fontSize: '13px',
                            backgroundColor: '#f8f9fa',
                            resize: 'vertical',
                            boxSizing: 'border-box'
                          }}
                          value={localCodes[task._id] || ""}
                          onChange={(e) => handleCodeChange(task._id, e.target.value)}
                          placeholder="Write code or notes here. All group members can edit in real‑time."
                        />
                      </div>
                      
                      {/* File Upload Section with real-time */}
                      <div style={{ marginTop: '16px', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          <input
                            type="file"
                            id={`file-${task._id}`}
                            style={{ display: 'none' }}
                            onChange={async (e) => {
                              const file = e.target.files[0];
                              if (!file) return;
        
                              const formData = new FormData();
                              formData.append('file', file);
        
                              try {
                                const res = await API.post(`/upload/${task._id}`, formData, {
                                  headers: { 'Content-Type': 'multipart/form-data' }
                                });
                                
                                // Update local state
                                setTasks(prevTasks => prevTasks.map(t => 
                                  t._id === task._id ? { ...t, attachments: [...(t.attachments || []), res.data.attachment] } : t
                                ));
                                
                                // Emit real-time file upload event
                                if (socket) {
                                  socket.emit('file-uploaded', {
                                    groupId,
                                    taskId: task._id,
                                    attachment: res.data.attachment
                                  });
                                }
                                
                                toast.success('File uploaded');
                                e.target.value = '';
                              } catch (err) {
                                toast.error('Upload failed');
                              }
                            }}
                          />
                          <button
                            onClick={() => document.getElementById(`file-${task._id}`).click()}
                            className="btn-primary"
                            style={{ padding: '6px 12px', fontSize: '12px' }}
                          >
                            📎 Upload
                          </button>
                        </div>
  
                        {/* Attachments List */}
                        {task.attachments && task.attachments.length > 0 && (
                          <div style={{ marginTop: '12px' }}>
                            <p style={{ fontSize: '12px', fontWeight: '500', color: '#475569', marginBottom: '8px' }}>Attachments:</p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                              {task.attachments.map((att, idx) => (
                                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f1f5f9', padding: '4px 12px', borderRadius: '20px' }}>
                                  <a href={att.url} target="_blank" rel="noopener noreferrer" style={{ color: '#4361ee', textDecoration: 'none', fontSize: '12px' }}>
                                    📄 {att.filename}
                                  </a>
                                  {isAdmin && (
                                    <button
                                      onClick={() => {
                                        setCurrentTaskForFile(task);
                                        setFileToDelete(att);
                                        setFileDeleteModalOpen(true);
                                      }}
                                      style={{ background: 'none', border: 'none', color: '#ef233c', cursor: 'pointer', fontSize: '14px' }}
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        onClick={() => updateTaskStatus(task._id, task.status)}
                        className={statusBtn.class}
                        style={{ padding: '8px 16px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontWeight: '600', fontSize: '13px' }}
                      >
                        {statusBtn.text}
                      </button>
                      
                      {/* Edit Button for Admin */}
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setTaskToEdit(task);
                            setEditModalOpen(true);
                          }}
                          style={{ 
                            padding: '8px 16px', 
                            borderRadius: '10px', 
                            border: 'none', 
                            cursor: 'pointer', 
                            fontWeight: '600', 
                            fontSize: '13px',
                            backgroundColor: '#f39c12',
                            color: 'white'
                          }}
                        >
                          Edit
                        </button>
                      )}
                      
                      {isAdmin && (
                        <button
                          onClick={() => handleDeleteClick(task)}
                          className="btn-danger"
                          style={{ padding: '8px 16px' }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default GroupDetail;