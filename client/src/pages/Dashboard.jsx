import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import toast from 'react-hot-toast';
import ConfirmModal from '../components/ConfirmModal';

const Dashboard = () => {
  const { user, logout } = useContext(AuthContext);
  const [groups, setGroups] = useState([]);
  const [groupTasks, setGroupTasks] = useState({});
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchGroups();
  }, []);

  // Fetch tasks whenever groups change
  useEffect(() => {
    if (groups.length > 0) {
      fetchTasksForAllGroups();
    }
  }, [groups]);

  const fetchGroups = async () => {
    try {
      const res = await API.get('/groups');
      setGroups(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTasksForAllGroups = async () => {
    const tasksMap = {};
    for (const group of groups) {
      try {
        const res = await API.get(`/tasks/group/${group._id}`);
        tasksMap[group._id] = res.data;
      } catch (err) {
        console.error(`Failed to fetch tasks for group ${group._id}`);
        tasksMap[group._id] = [];
      }
    }
    setGroupTasks(tasksMap);
  };

  // Calculate completion percentage for a group
  const calculateProgress = (groupId) => {
    const tasks = groupTasks[groupId] || [];
    if (tasks.length === 0) return 0;
    const completed = tasks.filter(task => task.status === 'done').length;
    return (completed / tasks.length) * 100;
  };

  const handleDeleteClick = (group) => {
    setGroupToDelete(group);
    setModalOpen(true);
  };

  const confirmDelete = async () => {
    if (groupToDelete) {
      try {
        await API.delete(`/groups/${groupToDelete._id}`);
        setGroups(groups.filter(group => group._id !== groupToDelete._id));
        toast.success(`"${groupToDelete.name}" deleted`);
      } catch (err) {
        toast.error('Failed to delete group');
      }
    }
    setModalOpen(false);
    setGroupToDelete(null);
  };

  const createGroup = async (e) => {
    e.preventDefault();
    const name = e.target.groupName.value;
    if (!name) return;
    try {
      const res = await API.post('/groups', { name });
      setGroups([...groups, res.data]);
      e.target.reset();
      setShowCreate(false);
      toast.success('Group created');
    } catch (err) {
      toast.error('Failed to create group');
    }
  };

  const joinGroup = async (e) => {
    e.preventDefault();
    const code = e.target.inviteCode.value;
    if (!code) return;
    try {
      await API.post('/groups/join', { inviteCode: code });
      fetchGroups();
      e.target.reset();
      setShowJoin(false);
      toast.success('Joined group');
    } catch (err) {
      toast.error('Failed to join');
    }
  };

  return (
    <div>
      {/* Modal */}
      <ConfirmModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Group?"
        message={`Are you sure you want to delete "${groupToDelete?.name}"? This will permanently remove all tasks and cannot be undone.`}
        confirmText="Delete Group"
        cancelText="Cancel"
      />

      {/* Navbar */}
      <div className="navbar">
        <h1 style={{ fontSize: '28px', fontWeight: 'bold' }} className="gradient-text">DriftTask</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <span style={{ color: '#475569' }}>👋 Welcome, <strong>{user?.name}</strong></span>
          <button onClick={logout} className="btn-danger">Logout</button>
        </div>
      </div>

      <div className="container-modern">
        {/* Welcome Banner */}
        <div className="card" style={{ padding: '24px', marginBottom: '32px', background: 'linear-gradient(135deg, #4361ee 0%, #7209b7 100%)', color: 'white' }}>
          <h2 style={{ fontSize: '24px', marginBottom: '8px' }}>Welcome back, {user?.name}! 👋</h2>
          <p style={{ opacity: 0.9 }}>Manage your groups and tasks collaboratively with your team.</p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '16px', marginBottom: '32px' }}>
          <button onClick={() => { setShowCreate(!showCreate); setShowJoin(false); }} className="btn-primary">
            + Create New Group
          </button>
          <button onClick={() => { setShowJoin(!showJoin); setShowCreate(false); }} className="btn-success">
            Join Existing Group
          </button>
        </div>

        {/* Create Group Form */}
        {showCreate && (
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <h3 style={{ fontSize: '18px', marginBottom: '16px', color: '#1e293b' }}>Create New Group</h3>
            <form onSubmit={createGroup} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <input type="text" name="groupName" placeholder="Enter group name" className="input-modern" style={{ flex: 1 }} required />
              <button type="submit" className="btn-primary">Create</button>
              <button type="button" onClick={() => setShowCreate(false)} className="btn-danger">Cancel</button>
            </form>
          </div>
        )}

        {/* Join Group Form */}
        {showJoin && (
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <h3 style={{ fontSize: '18px', marginBottom: '16px', color: '#1e293b' }}>Join Group with Invite Code</h3>
            <form onSubmit={joinGroup} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <input type="text" name="inviteCode" placeholder="Enter 6-digit code" className="input-modern" style={{ flex: 1 }} required />
              <button type="submit" className="btn-success">Join</button>
              <button type="button" onClick={() => setShowJoin(false)} className="btn-danger">Cancel</button>
            </form>
          </div>
        )}

        {/* Groups Section */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '22px', fontWeight: '600', color: '#1e293b' }}>Your Groups</h2>
          <span style={{ color: '#64748b', fontSize: '14px' }}>{groups.length} {groups.length === 1 ? 'group' : 'groups'}</span>
        </div>

        {groups.length === 0 ? (
          <div className="card" style={{ padding: '60px', textAlign: 'center' }}>
            <p style={{ color: '#64748b', marginBottom: '16px' }}>You haven't joined any groups yet.</p>
            <p style={{ color: '#94a3b8', fontSize: '14px' }}>Create a new group or join one using an invite code.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '24px' }}>
            {groups.map((group) => {
              const progress = calculateProgress(group._id);
              const tasksForGroup = groupTasks[group._id] || [];
              const completedCount = tasksForGroup.filter(t => t.status === 'done').length;
              
              return (
                <div key={group._id} className="card" style={{ padding: '20px', transition: 'all 0.3s ease' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>{group.name}</h3>
                    {group.owner === user?.id ? (
                      <span className="badge badge-owner">Owner</span>
                    ) : (
                      <span className="badge" style={{ background: '#e2e8f0', color: '#475569' }}>Member</span>
                    )}
                  </div>
                  <p style={{ color: '#64748b', marginBottom: '16px', fontSize: '13px' }}>
                    Invite Code: <strong style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '4px 8px', borderRadius: '6px' }}>{group.inviteCode}</strong>
                  </p>
                  
                  {/* Progress Bar */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#475569', marginBottom: '4px' }}>
                      <span>Task Progress</span>
                      <span>{completedCount} / {tasksForGroup.length} tasks completed ({Math.round(progress)}%)</span>
                    </div>
                    <div style={{ backgroundColor: '#e2e8f0', borderRadius: '10px', height: '8px', overflow: 'hidden' }}>
                      <div style={{ 
                        backgroundColor: progress === 100 ? '#2ecc71' : '#4361ee', 
                        width: `${progress}%`, 
                        height: '100%',
                        borderRadius: '10px',
                        transition: 'width 0.3s ease'
                      }} />
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button 
                      onClick={() => navigate(`/groups/${group._id}`)} 
                      className="btn-primary" 
                      style={{ flex: 1, padding: '8px 16px' }}
                    >
                      View Tasks ({tasksForGroup.length})
                    </button>
                    {group.owner === user?.id && (
                      <button onClick={() => handleDeleteClick(group)} className="btn-danger" style={{ padding: '8px 20px' }}>
                        Delete
                      </button>
                    )}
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

export default Dashboard;