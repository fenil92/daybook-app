// src/App.tsx
import React, { useState, useEffect } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  getDocs,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { Calendar, Plus, Download, LogOut, Eye, EyeOff } from "lucide-react";

interface Entry {
  id: string;
  description: string;
  amount?: number;
  type: "credit" | "debit" | "pending";
  date: string;
  userId: string;
  timestamp: Date;
}

interface EntryForm {
  description: string;
  amount?: string;
  type: "credit" | "debit" | "pending";
}

interface DateSummary {
  credit: number;
  debit: number;
  pending: number;
  count: number;
}

interface MonthlySummary {
  totalCredit: number;
  totalDebit: number;
  totalPending: number;
}

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [entries, setEntries] = useState<Record<string, Entry[]>>({});
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [currentEntry, setCurrentEntry] = useState<EntryForm>({
    description: "",
    amount: "",
    type: "credit",
  });
  const [showLogin, setShowLogin] = useState<boolean>(true);
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [currentMonth, setCurrentMonth] = useState<number>(
    new Date().getMonth()
  );
  const [currentYear, setCurrentYear] = useState<number>(
    new Date().getFullYear()
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editEntry, setEditEntry] = useState<EntryForm | null>(null);

  // Authentication functions
  const handleLogin = async (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error: any) {
      alert("Login failed: " + error.message);
    }
    setLoading(false);
  };

  const handleRegister = async (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      setIsRegistering(false);
    } catch (error: any) {
      alert("Registration failed: " + error.message);
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    await signOut(auth);
    setEntries({});
    setEmail("");
    setPassword("");
  };

  const handleSaveEdit = async (entryId: string) => {
    if (!editEntry || !user) return;
    setLoading(true);
    try {
      const updatedEntry = {
        ...editEntry,
        amount: editEntry.amount ? parseFloat(editEntry.amount) : 0,
      };
      await setDoc(doc(db, "entries", entryId), {
        ...updatedEntry,
        id: entryId,
        date: selectedDate,
        userId: user.uid,
        timestamp: new Date(),
      });
      // Update local state
      setEntries((prev) => ({
        ...prev,
        [selectedDate]: prev[selectedDate].map((entry) =>
          entry.id === entryId
            ? {
                ...entry,
                ...updatedEntry,
                amount: updatedEntry.amount,
                timestamp: new Date(),
              }
            : entry
        ),
      }));
      setEditingEntryId(null);
      setEditEntry(null);
    } catch (error) {
      alert("Failed to update entry");
    }
    setLoading(false);
  };

  // Load entries from Firebase
  const loadEntries = async (currentUser?: User | null) => {
    const authUser = currentUser ?? user;
    if (!authUser) return;
    setLoading(true);
    try {
      // Simple query without orderBy (no index needed)
      const q = query(
        collection(db, "entries"),
        where("userId", "==", authUser.uid)
      );

      const querySnapshot = await getDocs(q);
      const loadedEntries: Record<string, Entry[]> = {};
      const allEntries: Entry[] = [];

      querySnapshot.forEach((doc) => {
        const entryData = doc.data();
        const entry: Entry = {
          id: doc.id,
          description: entryData.description,
          amount: entryData.amount,
          type: entryData.type,
          date: entryData.date,
          userId: entryData.userId,
          timestamp: entryData.timestamp?.toDate() || new Date(),
        };
        allEntries.push(entry);
      });

      // Sort in JavaScript instead of Firestore
      allEntries.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );

      // Group by date
      allEntries.forEach((entry) => {
        const date = entry.date;
        if (!loadedEntries[date]) {
          loadedEntries[date] = [];
        }
        loadedEntries[date].push(entry);
      });

      setEntries(loadedEntries);
    } catch (error) {
      console.error("Error loading entries:", error);
      alert("Failed to load entries");
    }
    setLoading(false);
  };

  // Add new entry
  const addEntry = async () => {
    if (!currentEntry.description || !user) {
      alert("Please fill in all fields");
      return;
    }
    const amountValue = currentEntry.amount
      ? parseFloat(currentEntry.amount)
      : 0;
    const newEntry: Entry = {
      id: Date.now().toString(),
      description: currentEntry.description,
      amount: amountValue,
      type: currentEntry.type,
      date: selectedDate,
      userId: user.uid,
      timestamp: new Date(),
    };

    setLoading(true);
    try {
      // Save to Firebase
      await setDoc(doc(db, "entries", newEntry.id), newEntry);

      // Update local state
      const dateEntries = entries[selectedDate] || [];
      setEntries((prev) => ({
        ...prev,
        [selectedDate]: [...dateEntries, newEntry],
      }));

      // Reset form
      setCurrentEntry({ description: "", amount: "", type: "credit" });
    } catch (error) {
      console.error("Error adding entry:", error);
      alert("Failed to add entry");
    }
    setLoading(false);
  };

  // Delete entry
  const deleteEntry = async (entryId: string) => {
    // eslint-disable-next-line no-restricted-globals
    if (!confirm("Are you sure you want to delete this entry?")) return;

    setLoading(true);
    try {
      await deleteDoc(doc(db, "entries", entryId));

      const dateEntries = entries[selectedDate] || [];
      setEntries((prev) => ({
        ...prev,
        [selectedDate]: dateEntries.filter((entry) => entry.id !== entryId),
      }));
    } catch (error) {
      console.error("Error deleting entry:", error);
      alert("Failed to delete entry");
    }
    setLoading(false);
  };

  // Generate monthly summary
  const generateMonthlySummary = (): MonthlySummary => {
    const monthStart = new Date(currentYear, currentMonth, 1);
    const monthEnd = new Date(currentYear, currentMonth + 1, 0);

    let totalCredit = 0;
    let totalDebit = 0;
    let totalPending = 0;

    Object.keys(entries).forEach((date) => {
      const entryDate = new Date(date);
      if (entryDate >= monthStart && entryDate <= monthEnd) {
        entries[date].forEach((entry) => {
          switch (entry.type) {
            case "credit":
              totalCredit += entry?.amount || 0;
              break;
            case "debit":
              totalDebit += entry?.amount || 0;
              break;
            case "pending":
              totalPending += entry?.amount || 0;
              break;
          }
        });
      }
    });

    return { totalCredit, totalDebit, totalPending };
  };

  // Export monthly summary
 const exportMonthlySummary = () => {
  const monthStart = new Date(currentYear, currentMonth, 1);
  const monthEnd = new Date(currentYear, currentMonth + 1, 0);

  let csvContent = `Daybook - ${monthName} ${currentYear}\n\nDate,Description,Amount,Type\n`;

  Object.keys(entries)
    .sort()
    .forEach((date) => {
      const entryDate = new Date(date);
      if (entryDate >= monthStart && entryDate <= monthEnd) {
        entries[date].forEach((entry) => {
          csvContent += `${date},"${entry.description.replace(/"/g, '""')}",${entry.amount ?? ""},${entry.type}\n`;
        });
      }
    });

  // Optionally, add a summary at the end
  const summary = generateMonthlySummary();
  csvContent += `\nSummary,,,\nCredit,${summary.totalCredit}\nDebit,${summary.totalDebit}\nPending,${summary.totalPending}\nNet Balance,${summary.totalCredit - summary.totalDebit}\n`;

  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `daybook-${monthName}-${currentYear}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

  // Get calendar days for current month
  const getCalendarDays = (): (number | null)[] => {
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const days: (number | null)[] = [];

    // Empty cells for days before month starts
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    // Days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(day);
    }

    return days;
  };

  // Get entry summary for a date
  const getDateSummary = (day: number | null): DateSummary | null => {
    if (!day) return null;
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
      2,
      "0"
    )}-${String(day).padStart(2, "0")}`;
    const dayEntries = entries[dateStr] || [];

    if (dayEntries.length === 0) return null;

    let credit = 0,
      debit = 0,
      pending = 0;
    dayEntries.forEach((entry) => {
      switch (entry.type) {
        case "credit":
          credit += entry.amount || 0;
          break;
        case "debit":
          debit += entry.amount || 0;
          break;
        case "pending":
          pending += entry.amount || 0;
          break;
      }
    });

    return { credit, debit, pending, count: dayEntries.length };
  };

  // Handle Enter key press for login
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (isRegistering) {
        handleRegister();
      } else {
        handleLogin();
      }
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUser(user);
        setShowLogin(false);
        loadEntries(user);
      } else {
        setUser(null);
        setShowLogin(true);
        setEntries({});
      }
    });

    return () => unsubscribe();
  }, []);

  if (showLogin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <Calendar className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-gray-800">Daybook</h1>
            <p className="text-gray-600">Track your daily finances</p>
          </div>

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyPress={handleKeyPress}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Enter your email"
                required
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent pr-12"
                  placeholder="Enter your password"
                  required
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
                  disabled={loading}
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            <button
              onClick={isRegistering ? handleRegister : handleLogin}
              disabled={loading}
              className="w-full bg-indigo-600 text-white py-3 rounded-lg hover:bg-indigo-700 transition-colors font-medium disabled:opacity-50"
            >
              {loading ? "Loading..." : isRegistering ? "Register" : "Login"}
            </button>
          </div>

          <div className="mt-6 text-center">
            <button
              onClick={() => setIsRegistering(!isRegistering)}
              disabled={loading}
              className="text-indigo-600 hover:text-indigo-700 font-medium disabled:opacity-50"
            >
              {isRegistering
                ? "Already have an account? Login"
                : "Need an account? Register"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentMonthSummary = generateMonthlySummary();
  const monthName = new Date(currentYear, currentMonth).toLocaleString(
    "default",
    { month: "long" }
  );

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <Calendar className="w-8 h-8 text-indigo-600" />
            <h1 className="text-2xl font-bold text-gray-800">Daybook</h1>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-gray-600">Welcome, {user?.email}</span>
            <button
              onClick={handleLogout}
              className="flex items-center space-x-2 px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar Section */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-sm p-6">
              {/* Month Navigation */}
              <div className="flex justify-between items-center mb-6">
                <button
                  onClick={() => {
                    if (currentMonth === 0) {
                      setCurrentMonth(11);
                      setCurrentYear(currentYear - 1);
                    } else {
                      setCurrentMonth(currentMonth - 1);
                    }
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  ← Prev
                </button>
                <h2 className="text-xl font-semibold text-gray-800">
                  {monthName} {currentYear}
                </h2>
                <button
                  onClick={() => {
                    if (currentMonth === 11) {
                      setCurrentMonth(0);
                      setCurrentYear(currentYear + 1);
                    } else {
                      setCurrentMonth(currentMonth + 1);
                    }
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Next →
                </button>
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-2 mb-4">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <div
                      key={day}
                      className="text-center font-medium text-gray-500 py-2"
                    >
                      {day}
                    </div>
                  )
                )}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {getCalendarDays().map((day, index) => {
                  if (!day) {
                    return <div key={index} className="h-20"></div>;
                  }

                  const dateStr = `${currentYear}-${String(
                    currentMonth + 1
                  ).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const summary = getDateSummary(day);
                  const isSelected = selectedDate === dateStr;
                  const isToday =
                    dateStr === new Date().toISOString().split("T")[0];

                  return (
                    <div
                      key={day}
                      onClick={() => setSelectedDate(dateStr)}
                      className={`h-20 p-2 border rounded-lg cursor-pointer transition-all ${
                        isSelected
                          ? "border-indigo-500 bg-indigo-50"
                          : isToday
                          ? "border-green-500 bg-green-50"
                          : summary
                          ? "border-gray-300 bg-gray-50"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <div className="font-medium text-sm">{day}</div>
                      {summary && (
                        <div className="text-xs space-y-1 mt-1">
                          {summary.credit > 0 && (
                            <div className="text-green-600">
                              +₹{summary.credit}
                            </div>
                          )}
                          {summary.debit > 0 && (
                            <div className="text-red-600">
                              -₹{summary.debit}
                            </div>
                          )}
                          {summary.pending > 0 && (
                            <div className="text-yellow-600">
                              ~₹{summary.pending}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Entry Section */}
          <div className="space-y-6">
            {/* Monthly Summary */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-800">
                  Monthly Summary
                </h3>
                <button
                  onClick={exportMonthlySummary}
                  className="flex items-center space-x-2 px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Export</span>
                </button>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-green-600">Credit:</span>
                  <span className="font-medium">
                    ₹{currentMonthSummary.totalCredit.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-600">Debit:</span>
                  <span className="font-medium">
                    ₹{currentMonthSummary.totalDebit.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-yellow-600">Pending:</span>
                  <span className="font-medium">
                    ₹{currentMonthSummary.totalPending.toFixed(2)}
                  </span>
                </div>
                <div className="border-t pt-3 flex justify-between font-semibold">
                  <span>Net Balance:</span>
                  <span
                    className={
                      currentMonthSummary.totalCredit -
                        currentMonthSummary.totalDebit >=
                      0
                        ? "text-green-600"
                        : "text-red-600"
                    }
                  >
                    ₹
                    {(
                      currentMonthSummary.totalCredit -
                      currentMonthSummary.totalDebit
                    ).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Add Entry Form */}
            <div className="bg-white rounded-xl shadow-sm p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Add Entry
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Date
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <input
                    type="text"
                    value={currentEntry.description}
                    onChange={(e) =>
                      setCurrentEntry({
                        ...currentEntry,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Enter description"
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    value={currentEntry.amount}
                    onChange={(e) =>
                      setCurrentEntry({
                        ...currentEntry,
                        amount: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Enter amount"
                    step="0.01"
                    min="0"
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Type
                  </label>
                  <select
                    value={currentEntry.type}
                    onChange={(e) =>
                      setCurrentEntry({
                        ...currentEntry,
                        type: e.target.value as "credit" | "debit" | "pending",
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    disabled={loading}
                  >
                    <option value="credit">Credit</option>
                    <option value="debit">Debit</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <button
                  onClick={addEntry}
                  disabled={loading}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{loading ? "Adding..." : "Add Entry"}</span>
                </button>
              </div>
            </div>

            {/* Daily Entries */}
            {entries[selectedDate] && entries[selectedDate].length > 0 && (
              <div className="bg-white rounded-xl shadow-sm p-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Entries for {new Date(selectedDate).toLocaleDateString()}
                </h3>
                <div className="space-y-3">
                  {entries[selectedDate].map((entry, index) => (
                    <div
                      key={entry.id}
                      className="flex justify-between items-center p-3 bg-gray-50 rounded-lg"
                    >
                      {editingEntryId === entry.id ? (
                        // Edit Form
                        <div className="flex-1 space-y-2">
                          <input
                            type="text"
                            value={editEntry?.description || ""}
                            onChange={(e) =>
                              setEditEntry((edit) => ({
                                ...edit!,
                                description: e.target.value,
                              }))
                            }
                            className="w-full px-2 py-1 border rounded"
                            placeholder="Description"
                            disabled={loading}
                          />
                          <input
                            type="number"
                            value={editEntry?.amount || ""}
                            onChange={(e) =>
                              setEditEntry((edit) => ({
                                ...edit!,
                                amount: e.target.value,
                              }))
                            }
                            className="w-full px-2 py-1 border rounded"
                            placeholder="Amount"
                            min="0"
                            step="0.01"
                            disabled={loading}
                          />
                          <select
                            value={editEntry?.type}
                            onChange={(e) =>
                              setEditEntry((edit) => ({
                                ...edit!,
                                type: e.target.value as
                                  | "credit"
                                  | "debit"
                                  | "pending",
                              }))
                            }
                            className="w-full px-2 py-1 border rounded"
                            disabled={loading}
                          >
                            <option value="credit">Credit</option>
                            <option value="debit">Debit</option>
                            <option value="pending">Pending</option>
                          </select>
                          <div className="flex space-x-2 mt-2">
                            <button
                              onClick={() => handleSaveEdit(entry.id)}
                              className="px-3 py-1 bg-green-500 text-white rounded"
                              disabled={loading}
                            >
                              Save
                            </button>
                            <button
                              onClick={() => {
                                setEditingEntryId(null);
                                setEditEntry(null);
                              }}
                              className="px-3 py-1 bg-gray-300 rounded"
                              disabled={loading}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        // Normal display
                        <>
                          <div>
                            <div className="font-medium">
                              {entry.description}
                            </div>
                            <div
                              className={`text-sm ${
                                entry.type === "credit"
                                  ? "text-green-600"
                                  : entry.type === "debit"
                                  ? "text-red-600"
                                  : "text-yellow-600"
                              }`}
                            >
                              {entry.type === "credit"
                                ? "+"
                                : entry.type === "debit"
                                ? "-"
                                : "~"}
                              ₹{entry.amount?.toFixed(2)}
                            </div>
                          </div>
                          <div className="flex space-x-2">
                            <button
                              onClick={() => {
                                setEditingEntryId(entry.id);
                                setEditEntry({
                                  description: entry.description,
                                  amount: entry.amount?.toString() || "",
                                  type: entry.type,
                                });
                              }}
                              className="text-blue-500 hover:text-blue-700 text-sm px-2 py-1 rounded disabled:opacity-50"
                              disabled={loading}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteEntry(entry.id)}
                              disabled={loading}
                              className="text-red-500 hover:text-red-700 text-sm px-2 py-1 rounded disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
