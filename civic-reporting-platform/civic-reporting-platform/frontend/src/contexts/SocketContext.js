import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const { user, isAuthenticated } = useAuth();
  const socketRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated && user) {
      connectSocket();
    } else {
      disconnectSocket();
    }

    return () => {
      disconnectSocket();
    };
  }, [isAuthenticated, user]);

  const connectSocket = () => {
    if (socketRef.current?.connected) {
      return;
    }

    const serverUrl = process.env.REACT_APP_WS_URL || process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
    
    socketRef.current = io(serverUrl, {
      auth: {
        token: localStorage.getItem('accessToken'),
      },
      transports: ['websocket', 'polling'],
    });

    socketRef.current.on('connect', () => {
      console.log('WebSocket connected');
      setConnected(true);
      setSocket(socketRef.current);
      
      // Join appropriate rooms based on user role
      if (user) {
        socketRef.current.emit('join', {
          userType: user.role === 'citizen' ? 'citizen' : 'admin',
          userId: user.id,
          departmentId: user.departmentId
        });
      }
    });

    socketRef.current.on('disconnect', () => {
      console.log('WebSocket disconnected');
      setConnected(false);
    });

    socketRef.current.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      setConnected(false);
    });

    // Listen for new reports (for admins)
    socketRef.current.on('new_report', (data) => {
      if (user?.role !== 'citizen') {
        addNotification({
          type: 'new_report',
          title: 'New Report Submitted',
          message: `New ${data.category} report: ${data.title}`,
          data,
          timestamp: new Date()
        });
      }
    });

    // Listen for report status updates (for citizens)
    socketRef.current.on('report_status_updated', (data) => {
      if (user?.role === 'citizen') {
        addNotification({
          type: 'status_update',
          title: 'Report Status Updated',
          message: `Your report ${data.reportId} status changed to: ${data.status}`,
          data,
          timestamp: new Date()
        });
      }
    });

    // Listen for department-specific notifications
    socketRef.current.on('department_new_report', (data) => {
      if (user?.role === 'admin' || user?.role === 'super_admin') {
        addNotification({
          type: 'department_report',
          title: 'New Report for Department',
          message: `New report assigned to your department: ${data.title}`,
          data,
          timestamp: new Date()
        });
      }
    });

    // Listen for chatbot-related real-time updates
    socketRef.current.on('chatbot_report_created', (data) => {
      addNotification({
        type: 'chatbot_report',
        title: 'Report Created via Chat',
        message: `Report ${data.reportNumber} was created through chatbot`,
        data,
        timestamp: new Date()
      });
    });
  };

  const disconnectSocket = () => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    }
  };

  const addNotification = (notification) => {
    setNotifications(prev => [
      { ...notification, id: Date.now() },
      ...prev.slice(0, 49) // Keep only latest 50 notifications
    ]);
  };

  const removeNotification = (id) => {
    setNotifications(prev => prev.filter(notif => notif.id !== id));
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  const emit = (event, data) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data);
    }
  };

  const value = {
    socket: socketRef.current,
    connected,
    notifications,
    addNotification,
    removeNotification,
    clearNotifications,
    emit,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};