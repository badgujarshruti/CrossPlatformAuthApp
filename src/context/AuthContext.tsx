import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  role?: string;
  bio?: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  bio: string;
  createdAt: string;
}

interface AuthContextType {
  user: SessionUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, confirmPassword: string) => Promise<void>;
  updateProfile: (updates: { name: string; role: string; bio: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const USERS_DB_KEY = 'app_registered_users_db';
const SESSION_KEY = 'app_active_session';
const AUTH_API_URL = 'https://taskflow-sync-server.onrender.com/api/auth';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_\-+=])[A-Za-z\d@$!\%*?&#^()_\-+=]{8,}$/;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY).then((stored) => {
      if (stored) setUser(JSON.parse(stored));
      setIsLoading(false);
    });
  }, []);

  const getUsersDB = async (): Promise<UserAccount[]> => {
    const raw = await AsyncStorage.getItem(USERS_DB_KEY);
    return raw ? JSON.parse(raw) : [];
  };

  const cacheUserLocally = async (session: SessionUser, password?: string) => {
    const users = await getUsersDB();
    const idx = users.findIndex((u) => u.email === session.email);
    const updatedAccount: UserAccount = {
      id: session.id,
      name: session.name,
      email: session.email,
      password: password ?? (idx !== -1 ? users[idx].password : ''),
      role: session.role,
      bio: session.bio,
      createdAt: session.createdAt,
    };

    if (idx !== -1) {
      users[idx] = updatedAccount;
    } else {
      users.push(updatedAccount);
    }

    await AsyncStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  };

  const signup = async (name: string, email: string, password: string, confirmPassword: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      throw new Error('Full name must be at least 2 characters long.');
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Please enter a valid email address (e.g., name@domain.com).');
    }
    if (!STRONG_PASSWORD_REGEX.test(password)) {
      throw new Error(
        'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special symbol (@$!%*?&#).'
      );
    }
    if (password !== confirmPassword) {
      throw new Error('Passwords do not match.');
    }

    const defaultRole = 'Software Developer';
    const defaultBio = 'Building cross-platform web and mobile experiences.';

    const res = await fetch(`${AUTH_API_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        password,
        role: defaultRole,
        bio: defaultBio,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Registration failed. Please try again.');
    }

    const remoteUser = data.user || {};
    const session: SessionUser = {
      id: String(remoteUser.id ?? Date.now()),
      name: remoteUser.name || cleanName,
      email: remoteUser.email || cleanEmail,
      role: remoteUser.role || defaultRole,
      bio: remoteUser.bio || defaultBio,
      createdAt:
        remoteUser.createdAt ||
        new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };

    await cacheUserLocally(session, password);
    setUser(session);
  };

  const login = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both your email address and password.');
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Invalid email format.');
    }

    try {
      const res = await fetch(`${AUTH_API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Invalid email or password.');
      }

      const remoteUser = data.user || {};
      const session: SessionUser = {
        id: String(remoteUser.id ?? Date.now()),
        name: remoteUser.name || cleanEmail.split('@')[0],
        email: remoteUser.email || cleanEmail,
        role: remoteUser.role || 'Software Developer',
        bio: remoteUser.bio || 'Building cross-platform web and mobile experiences.',
        createdAt:
          remoteUser.createdAt ||
          new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      };

      await cacheUserLocally(session, password);
      setUser(session);
      return;
    } catch (err: any) {
      // Only fall back to local cache when the device is offline / unreachable
      const msg = String(err?.message || '');
      const isNetworkError =
        msg.includes('Network request failed') ||
        msg.includes('Failed to fetch') ||
        msg.includes('Load failed');

      if (!isNetworkError) {
        throw err;
      }

      const users = await getUsersDB();
      const matched = users.find((u) => u.email === cleanEmail);
      if (!matched) {
        throw new Error('Offline mode: No cached account found for this email.');
      }
      if (matched.password !== password) {
        throw new Error('Incorrect password. Please check your credentials and try again.');
      }

      const session: SessionUser = {
        id: matched.id,
        name: matched.name,
        email: matched.email,
        role: matched.role || 'Member',
        bio: matched.bio || 'Active workspace member.',
        createdAt: matched.createdAt,
      };
      setUser(session);
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  };

  const updateProfile = async (updates: { name: string; role: string; bio: string }) => {
    if (!user) return;
    const cleanName = updates.name.trim();
    if (cleanName.length < 2) {
      throw new Error('Name must be at least 2 characters.');
    }

    const updatedSession: SessionUser = {
      ...user,
      name: cleanName,
      role: updates.role.trim() || 'Member',
      bio: updates.bio.trim(),
    };

    try {
      await fetch(`${AUTH_API_URL}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: updatedSession.email,
          name: updatedSession.name,
          role: updatedSession.role,
          bio: updatedSession.bio,
        }),
      });
    } catch {
      // Keep local update even if offline
    }

    await cacheUserLocally(updatedSession);
    setUser(updatedSession);
  };

  const logout = async () => {
    setUser(null);
    await AsyncStorage.removeItem(SESSION_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, signup, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};