import React, { useState, useEffect, useContext, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../services/api";
import toast from "react-hot-toast";
import { AuthContext } from "../context/AuthContext";
import { useSocket } from '../context/SocketContext';

const GroupDetail = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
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

  useEffect(() => {
    fetchGroupDetails();
    fetchTasks();
  }, [groupId]);

  useEffect(() => {
    if (group && user) {
      const currentMember = group.members.find(
        (m) => m.user._id === user.id
      );
      setIsAdmin(currentMember?.role === "admin");
    }
  }, [group, user]);

  // Join group room when component mounts
  useEffect(() => {
    if (socket && groupId) {
      socket.emit('join-group', groupId);
      return () => {
        socket.emit('leave-group', groupId);
      };
    }
  }, [socket, groupId]);

  // Listen for code updates from other users
  useEffect(() => {
    if (!socket) return;
    const handleCodeUpdate = ({ taskId, code }) => {
      setLocalCodes(prev => ({ ...prev, [taskId]: code }));
      setTasks(prevTasks => prevTasks.map(t =>
        t._id === taskId ? { ...t, code } : t
      ));
    };
    socket.on('code-update', handleCodeUpdate);
    return () => socket.off('code-update', handleCodeUpdate);
  }, [socket]);

  // When tasks load, populate localCodes
  useEffect(() => {
    const codes = {};
    tasks.forEach(task => {
      codes[task._id] = task.code || '';
    });
    setLocalCodes(codes);
  }, [tasks]);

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

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) {
      toast.error("Task title is required");
      return;
    }

    // NEW: Due date validation
    if (newTask.dueDate) {
      const selectedDate = new Date(newTask.dueDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Reset time to compare only dates

      if (selectedDate < today) {
        toast.error("Due date cannot be before today's date");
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
      setShowCreateForm(false);
      setNewTask({
        title: "",
        description: "",
        assignedTo: "",
        priority: "medium",
        dueDate: "",
      });
      toast.success("Task created");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to create task");
    }
  };

  const updateTaskStatus = async (taskId, currentStatus) => {
    let newStatus;
    if (currentStatus === "todo") newStatus = "in-progress";
    else if (currentStatus === "in-progress") newStatus = "done";
    else return;

    try {
      await API.put(`/tasks/${taskId}`, { status: newStatus });
      setTasks(
        tasks.map((task) =>
          task._id === taskId ? { ...task, status: newStatus } : task
        )
      );
      toast.success("Task updated");
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to update task");
    }
  };

  const deleteTask = async (taskId) => {
    if (!isAdmin) {
      toast.error("Only admin can delete tasks");
      return;
    }
    if (!window.confirm("Delete this task?")) return;
    try {
      await API.delete(`/tasks/${taskId}`);
      setTasks(tasks.filter((task) => task._id !== taskId));
      toast.success("Task deleted");
    } catch (err) {
      toast.error("Failed to delete task");
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "todo":
        return "#ef4444";
      case "in-progress":
        return "#f59e0b";
      case "done":
        return "#10b981";
      default:
        return "#6b7280";
    }
  };

  const handleCodeChange = (taskId, newCode) => {
    setLocalCodes(prev => ({ ...prev, [taskId]: newCode }));
    setTasks(prevTasks => prevTasks.map(t =>
      t._id === taskId ? { ...t, code: newCode } : t
    ));

    // Broadcast to other group members
    if (socket) {
      socket.emit('code-change', { groupId, taskId, code: newCode });
    }

    // Debounce save to database (1 second after typing stops)
    if (saveTimeouts.current[taskId]) {
      clearTimeout(saveTimeouts.current[taskId]);
    }
    saveTimeouts.current[taskId] = setTimeout(() => {
      if (socket) {
        socket.emit('save-code', { taskId, code: newCode, userId: user.id });
      }
    }, 1000);
  };

  if (loading) return <div style={{ padding: "2rem" }}>Loading...</div>;
  if (!group) return null;

  return (
    <div style={{ padding: "2rem", maxWidth: "1200px", margin: "0 auto" }}>
      <button
        onClick={() => navigate("/dashboard")}
        style={{ marginBottom: "1rem", cursor: "pointer" }}
      >
        ← Back to Dashboard
      </button>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1.5rem",
        }}
      >
        <div>
          <h1>{group.name}</h1>
          <p>
            Invite Code: <strong>{group.inviteCode}</strong>
          </p>
          {!isAdmin && (
            <p style={{ fontSize: "0.8rem", color: "#6b7280", marginTop: "0.25rem" }}>
              You are a member. Only admin can create and assign tasks.
            </p>
          )}
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            style={{
              padding: "0.5rem 1rem",
              backgroundColor: "#3b82f6",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            + New Task
          </button>
        )}
      </div>

      {isAdmin && showCreateForm && (
        <form
          onSubmit={handleCreateTask}
          style={{
            backgroundColor: "#f9fafb",
            padding: "1rem",
            borderRadius: "8px",
            marginBottom: "2rem",
          }}
        >
          <h3>Create New Task</h3>
          <div style={{ marginBottom: "0.5rem" }}>
            <input
              type="text"
              placeholder="Task Title *"
              style={{
                width: "100%",
                padding: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: "4px",
              }}
              value={newTask.title}
              onChange={(e) =>
                setNewTask({ ...newTask, title: e.target.value })
              }
              required
            />
          </div>
          <div style={{ marginBottom: "0.5rem" }}>
            <textarea
              placeholder="Description (optional)"
              style={{
                width: "100%",
                padding: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: "4px",
              }}
              value={newTask.description}
              onChange={(e) =>
                setNewTask({ ...newTask, description: e.target.value })
              }
              rows="2"
            />
          </div>
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              marginBottom: "0.5rem",
              flexWrap: "wrap",
            }}
          >
            <select
              style={{
                padding: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: "4px",
              }}
              value={newTask.assignedTo}
              onChange={(e) =>
                setNewTask({ ...newTask, assignedTo: e.target.value })
              }
            >
              <option value="">Unassigned</option>
              {members.map((member) => (
                <option key={member.user._id} value={member.user._id}>
                  {member.user.name}
                </option>
              ))}
            </select>
            <select
              style={{
                padding: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: "4px",
              }}
              value={newTask.priority}
              onChange={(e) =>
                setNewTask({ ...newTask, priority: e.target.value })
              }
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
            </select>
            <input
              type="date"
              style={{
                padding: "0.5rem",
                border: "1px solid #ccc",
                borderRadius: "4px",
              }}
              value={newTask.dueDate}
              onChange={(e) =>
                setNewTask({ ...newTask, dueDate: e.target.value })
              }
              min={new Date().toISOString().split("T")[0]}
            />
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="submit"
              style={{
                padding: "0.5rem 1rem",
                backgroundColor: "#10b981",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              style={{
                padding: "0.5rem 1rem",
                backgroundColor: "#6b7280",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <h2>
        Tasks ({tasks.length})
        {!isAdmin && tasks.length === 0 && " - No tasks assigned to you"}
      </h2>

      {tasks.length === 0 ? (
        <p>
          {isAdmin
            ? "No tasks yet. Create one!"
            : "No tasks have been assigned to you yet."}
        </p>
      ) : (
        <div
          style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
        >
          {tasks.map((task) => (
            <div
              key={task._id}
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                padding: "1rem",
                backgroundColor: "white",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div>
                  <h3 style={{ margin: "0 0 0.25rem 0" }}>{task.title}</h3>
                  <p
                    style={{
                      margin: "0 0 0.5rem 0",
                      color: "#6b7280",
                      fontSize: "0.9rem",
                    }}
                  >
                    {task.description || "No description"}
                  </p>
                  <div
                    style={{
                      display: "flex",
                      gap: "1rem",
                      fontSize: "0.8rem",
                      color: "#4b5563",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      Priority:
                      <strong>
                        {task.priority?.charAt(0).toUpperCase() +
                          task.priority?.slice(1)}
                      </strong>
                    </span>
                    {task.assignedTo && (
                      <span>
                        Assigned to: <strong>{task.assignedTo.name}</strong>
                      </span>
                    )}
                    <span>
                      Created: {new Date(task.createdAt).toLocaleDateString()}
                    </span>
                    {task.dueDate && (
                      <span>
                        Due: {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <div style={{ marginTop: "0.75rem" }}>
                    <label style={{ fontSize: "0.8rem", fontWeight: "bold", display: "block", marginBottom: "0.25rem" }}>
                      Code / Notes (real‑time collaboration):
                    </label>
                    <textarea
                      rows="4"
                      style={{
                        width: "100%",
                        padding: "0.5rem",
                        fontFamily: "monospace",
                        fontSize: "0.85rem",
                        border: "1px solid #ccc",
                        borderRadius: "4px",
                        backgroundColor: "#f9fafb"
                      }}
                      value={localCodes[task._id] || ""}
                      onChange={(e) => handleCodeChange(task._id, e.target.value)}
                      placeholder="Write code or notes here. All group members can edit in real‑time."
                    />
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    onClick={() => updateTaskStatus(task._id, task.status)}
                    style={{
                      padding: "0.25rem 0.75rem",
                      backgroundColor: getStatusColor(task.status),
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                      fontSize: "0.8rem",
                    }}
                    title="Click to change status"
                  >
                    {task.status === "todo"
                      ? "To Do"
                      : task.status === "in-progress"
                        ? "In Progress"
                        : "Done"}
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => deleteTask(task._id)}
                      style={{
                        padding: "0.25rem 0.75rem",
                        backgroundColor: "#ef4444",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "0.8rem",
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GroupDetail;