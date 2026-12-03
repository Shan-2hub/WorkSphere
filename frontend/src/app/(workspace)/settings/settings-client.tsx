
"use client";
import { tokenStorage } from "@/lib/auth/token-storage";
import { useEffect, useState } from "react";
import {
  Settings,
  User,
  Bell,
  Palette,
  Building2,
  Save,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { authService } from "@/features/auth/auth.service";
import { apiClient } from "@/lib/api/client";
import { API_ENDPOINTS } from "@/lib/api/endpoints";

export default function SettingsPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [workspace, setWorkspace] = useState("WorkSphere Workspace");
  const [notifications, setNotifications] = useState(true);
  const [emailUpdates, setEmailUpdates] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSettings() {
      try {
        const user = await authService.getCurrentUser();
        setName(user.name);
        setEmail(user.email);

        const savedSettings = localStorage.getItem("worksphere-settings");
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings);
          setWorkspace(parsed.workspace ?? "WorkSphere Workspace");
          setNotifications(parsed.notifications ?? true);
          setEmailUpdates(parsed.emailUpdates ?? true);
        }
      } catch {
        setError("Unable to load your account information.");
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  async function handleSaveProfile() {
    setError("");
    setMessage("");

    if (name.trim().length < 2) {
      setError("Name must contain at least 2 characters.");
      return;
    }

    setSavingProfile(true);

    try {
      await apiClient.patch(API_ENDPOINTS.auth.profile, {
        name: name.trim(),
      });

      setMessage("Profile updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword() {
    setError("");
    setMessage("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);

    try {
      const response = await apiClient.patch(API_ENDPOINTS.auth.password, {
        currentPassword,
        newPassword,
      });

      if (!response || (response as { success?: boolean }).success === false) {
        throw new Error("Password change failed.");
      }

      // Clear local authentication immediately.
      // The backend has already revoked refresh tokens.
      tokenStorage.clearTokens();

      window.location.replace("/login");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to change password."
      );
      setSavingPassword(false);
    }
  }

  function handleSavePreferences() {
    setError("");
    setMessage("");

    localStorage.setItem(
      "worksphere-settings",
      JSON.stringify({
        workspace,
        notifications,
        emailUpdates,
      })
    );

    setSaved(true);
    setMessage("Preferences saved successfully.");

    window.setTimeout(() => setSaved(false), 2500);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl py-12 text-center text-sm text-slate-500">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-violet-100 p-2.5 text-violet-600">
            <Settings size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Settings
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your account and workspace preferences.
            </p>
          </div>
        </div>
      </div>

      {(message || error) && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            error
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {error || message}
        </div>
      )}

      {/* Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
          <User size={20} className="text-violet-600" />
          <div>
            <h2 className="font-semibold text-slate-900">Profile settings</h2>
            <p className="text-sm text-slate-500">
              Your personal account information
            </p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Full name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              value={email}
              type="email"
              readOnly
              className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-500 outline-none"
            />
            <p className="mt-1 text-xs text-slate-400">
              Email address cannot be changed here.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={16} />
            {savingProfile ? "Updating..." : "Update profile"}
          </button>
        </div>
      </section>

      {/* Change Password */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="relative">
  <input
    type={showCurrentPassword ? "text" : "password"}
    autoComplete="off"
    autoCorrect="off"
    spellCheck={false}
    readOnly
    onFocus={(e) => {
      e.currentTarget.removeAttribute("readonly");
    }}
    value={currentPassword}
    onChange={(e) => setCurrentPassword(e.target.value)}
    placeholder="Enter current password"
    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pr-12 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
  />

  <button
    type="button"
    onClick={() => setShowCurrentPassword((prev) => !prev)}
    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-violet-600"
    aria-label={showCurrentPassword ? "Hide password" : "Show password"}
  >
    {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
</div>

        <div className="relative">
        <input
          type={showNewPassword ? "text" : "password"}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Minimum 8 characters"
          className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pr-12 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
        />

        <button
          type="button"
          onClick={() => setShowNewPassword((prev) => !prev)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-violet-600"
          aria-label={showNewPassword ? "Hide password" : "Show password"}
        >
          {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        </div>

        <div className="relative">
          <input
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pr-12 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          />

          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-violet-600"
            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
          >
            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <div className="mt-5 flex justify-end">
  <button
    onClick={handleChangePassword}
    disabled={savingPassword}
    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
  >
    <LockKeyhole size={16} />
    {savingPassword ? "Changing..." : "Change password"}
  </button>
</div> 
      </section>

      {/* Workspace */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
          <Building2 size={20} className="text-violet-600" />
          <div>
            <h2 className="font-semibold text-slate-900">Workspace</h2>
            <p className="text-sm text-slate-500">
              Customize your workspace
            </p>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Workspace name
          </label>
          <input
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
            className="w-full max-w-md rounded-xl border border-slate-200 px-4 py-2.5 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          />
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
          <Bell size={20} className="text-violet-600" />
          <div>
            <h2 className="font-semibold text-slate-900">Notifications</h2>
            <p className="text-sm text-slate-500">
              Control how you receive updates
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-800">
                In-app notifications
              </p>
              <p className="text-xs text-slate-500">
                Updates about tasks and project activity
              </p>
            </div>
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
              className="h-5 w-5 accent-violet-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-800">
                Email notifications
              </p>
              <p className="text-xs text-slate-500">
                Receive important updates by email
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailUpdates}
              onChange={(e) => setEmailUpdates(e.target.checked)}
              className="h-5 w-5 accent-violet-600"
            />
          </label>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-3">
          <Palette size={20} className="text-violet-600" />
          <div>
            <h2 className="font-semibold text-slate-900">Appearance</h2>
            <p className="text-sm text-slate-500">
              Your WorkSphere interface
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-4">
          <div className="h-4 w-4 rounded-full bg-violet-600" />
          <div>
            <p className="text-sm font-medium text-slate-800">Violet theme</p>
            <p className="text-xs text-slate-500">
              Default WorkSphere appearance
            </p>
          </div>
        </div>
      </section>

      {/* Save preferences */}
      <div className="flex items-center justify-end gap-3">
        {saved && (
          <span className="text-sm font-medium text-emerald-600">
            Preferences saved!
          </span>
        )}

        <button
          onClick={handleSavePreferences}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700"
        >
          <Save size={16} />
          Save preferences
        </button>
      </div>
    </div>
  );
}
