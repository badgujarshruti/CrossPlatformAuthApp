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

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_\-+=])[A-Za-z\d@$!\%*?&#^()_\-+=]{8,}$/;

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

    const users = await getUsersDB();
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists. Please log in instead.');
    }

    const newAccount: UserAccount = {
      id: Date.now().toString(),
      name: cleanName,
      email: cleanEmail,
      password,
      role: 'Software Developer',
      bio: 'Building cross-platform web and mobile experiences.',
      createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };

    await AsyncStorage.setItem(USERS_DB_KEY, JSON.stringify([...users, newAccount]));

    const session: SessionUser = {
      id: newAccount.id,
      name: newAccount.name,
      email: newAccount.email,
      role: newAccount.role!,
      bio: newAccount.bio!,
      createdAt: newAccount.createdAt,
    };
    setUser(session);
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  };

  const login = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both your email address and password.');
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      throw new Error('Invalid email format.');
    }

    const users = await getUsersDB();
    const matched = users.find((u) => u.email === cleanEmail);

    if (!matched) {
      throw new Error('No account found with this email. Please create an account first.');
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

    const users = await getUsersDB();
    const updatedUsers = users.map((u) =>
      u.id === user.id
        ? { ...u, name: updatedSession.name, role: updatedSession.role, bio: updatedSession.bio }
        : u
    );

    await AsyncStorage.setItem(USERS_DB_KEY, JSON.stringify(updatedUsers));
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(updatedSession));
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