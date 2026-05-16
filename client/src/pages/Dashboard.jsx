import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import toast from 'react-hot-toast';

const Dashboard = () => {
  const { user, logout } = useContext(AuthContext);
  const [groups, setGroups] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    try {
      const res = await API.get('/groups');
      setGroups(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const deleteGroup = async (groupId, groupName) => {
    const confirm = window.confirm(
      `⚠️ WARNING: You are about to delete the group "${groupName}".\n\n` +
      `This will permanently delete:\n` +
      `- The group itself\n` +
      `- ALL tasks in this group\n` +
      `- All members will be removed\n\n` +
      `This action cannot be undone. Are you sure?`
    );
    
    if (!confirm) return;
    
    try {
      await API.delete(`/groups/${groupId}`);
      setGroups(groups.filter(group => group._id !== groupId));
      toast.success(`Group "${groupName}" deleted successfully`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete group");
    }
  };

  const createGroup = async (e) => {
    e.preventDefault();
    const name = e.target.groupName.value;
    if (!name) return;
    try {
      const res = await API.post('/groups', { name });
      setGroups([...groups, res.data]);
      e.target.reset();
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
      toast.success('Joined group');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to join group');
    }
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1>DriftTask Dashboard</h1>
        <button onClick={logout} style={{ padding: '0.5rem 1rem', cursor: 'pointer' }}>
          Logout
        </button>
      </div>
      
      <p style={{ marginBottom: '2rem' }}>Welcome, {user?.name}!</p>
      
      <h2>Your Groups</h2>
      {groups.length === 0 ? (
        <p>You haven't joined any groups yet.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {groups.map(group => (
            <li key={group._id} style={{ 
              margin: "0.5rem 0", 
              padding: "1rem", 
              border: "1px solid #e5e7eb", 
              borderRadius: "8px",
              backgroundColor: "white",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div>
                <strong>{group.name}</strong> 
                <span style={{ marginLeft: "0.5rem", color: "#6b7280", fontSize: "0.8rem" }}>
                  (Code: {group.inviteCode})
                </span>
                {group.owner === user?.id && (
                  <span style={{ 
                    marginLeft: "0.5rem", 
                    backgroundColor: "#10b981", 
                    color: "white", 
                    padding: "0.125rem 0.5rem", 
                    borderRadius: "4px", 
                    fontSize: "0.7rem" 
                  }}>
                    Owner
                  </span>
                )}
              </div>
              <div>
                <button 
                  onClick={() => navigate(`/groups/${group._id}`)}
                  style={{ 
                    padding: "0.3rem 0.8rem", 
                    backgroundColor: "#3b82f6", 
                    color: "white", 
                    border: "none", 
                    borderRadius: "4px", 
                    cursor: "pointer",
                    marginRight: "0.5rem",
                    fontSize: "0.8rem"
                  }}
                >
                  View Tasks
                </button>
                {group.owner === user?.id && (
                  <button 
                    onClick={() => deleteGroup(group._id, group.name)}
                    style={{ 
                      padding: "0.3rem 0.8rem", 
                      backgroundColor: "#ef4444", 
                      color: "white", 
                      border: "none", 
                      borderRadius: "4px", 
                      cursor: "pointer",
                      fontSize: "0.8rem"
                    }}
                  >
                    Delete Group
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      
      <div style={{ marginTop: '2rem', padding: '1rem', backgroundColor: '#f9fafb', borderRadius: '8px' }}>
        <h3>Create New Group</h3>
        <form onSubmit={createGroup} style={{ display: 'flex', gap: '0.5rem' }}>
          <input type="text" name="groupName" placeholder="Group Name" style={{ padding: '0.5rem', flex: 1, border: '1px solid #ccc', borderRadius: '4px' }} />
          <button type="submit" style={{ padding: '0.5rem 1rem', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Create Group</button>
        </form>
      </div>
      
      <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: '#f9fafb', borderRadius: '8px' }}>
        <h3>Join Group with Invite Code</h3>
        <form onSubmit={joinGroup} style={{ display: 'flex', gap: '0.5rem' }}>
          <input type="text" name="inviteCode" placeholder="Enter 6-digit code" style={{ padding: '0.5rem', flex: 1, border: '1px solid #ccc', borderRadius: '4px' }} />
          <button type="submit" style={{ padding: '0.5rem 1rem', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Join Group</button>
        </form>
      </div>
    </div>
  );
};

export default Dashboard;