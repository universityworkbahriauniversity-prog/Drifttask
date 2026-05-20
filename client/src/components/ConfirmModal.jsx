import React from 'react';

const ConfirmModal = ({ isOpen, onClose, onConfirm, title, message, confirmText = "Delete", cancelText = "Cancel" }) => {
  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      backdropFilter: 'blur(4px)'
    }}>
      <div className="card" style={{
        maxWidth: '400px',
        width: '90%',
        padding: '28px',
        textAlign: 'center',
        animation: 'modalFadeIn 0.2s ease'
      }}>
        {/* Warning Icon */}
        <div style={{
          width: '60px',
          height: '60px',
          background: '#fee2e2',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px'
        }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 8V12M12 16H12.01M3 12C3 16.9706 7.02944 21 12 21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3C7.02944 3 3 7.02944 3 12Z" stroke="#ef233c" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </div>

        <h3 style={{ fontSize: '22px', fontWeight: 'bold', color: '#1e293b', marginBottom: '12px' }}>
          {title}
        </h3>
        
        <p style={{ color: '#64748b', marginBottom: '24px', lineHeight: '1.5' }}>
          {message}
        </p>

        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button
            onClick={onClose}
            style={{
              padding: '10px 24px',
              background: '#e2e8f0',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: '600',
              color: '#475569',
              transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.background = '#cbd5e1'}
            onMouseLeave={(e) => e.target.style.background = '#e2e8f0'}
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: '10px 24px',
              background: '#ef233c',
              border: 'none',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: '600',
              color: 'white',
              transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.background = '#d90429'}
            onMouseLeave={(e) => e.target.style.background = '#ef233c'}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;