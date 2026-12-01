import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import Login, { ActivatePage, ResetPasswordPage, CoGuardianInvitePage, UnsubscribePage } from './components/Login.jsx'
import LockScreen from './components/LockScreen.jsx'
import ProfilePicker from './components/ProfilePicker.jsx'
import GuardianDashboard from './components/GuardianDashboard.jsx'
import KidDashboard from './components/KidDashboard.jsx'
import AdminDashboard from './components/AdminDashboard.jsx'
import Blogs from './components/Blogs.jsx'
import AboutPage from './components/AboutPage.jsx'
import PrivacyPolicyPage from './components/PrivacyPolicyPage.jsx'
import DeleteAccountPage from './components/DeleteAccountPage.jsx'
import { hideSplashScreen, setStatusBarForBrandBg, setStatusBarForLightBg } from './utils/nativeChrome.js'
import { addNotificationTapListener, registerForPushNotifications } from './utils/pushNotifications.js'
import TipOfTheDayModal from './components/TipOfTheDayModal.jsx'
import AppDownloadBanner from './components/AppDownloadBanner.jsx'
import { TourProvider } from './tour/TourContext.jsx'
import TourOverlay from './tour/TourOverlay.jsx'
import FirstRunPrompt from './tour/FirstRunPrompt.jsx'

function Loading() {
  return <div className="loading-text" style={{ marginTop: '20vh', fontSize: '1.2rem' }}>Loading...</div>
}

function LoginRoute() {
  const { user, deviceToken, loading } = useAuth()
  useEffect(() => { setStatusBarForLightBg() }, [])
  if (loading) return <Loading />
  if (user) return <Navigate to={user.role === 'admin' ? '/dashboard' : '/profiles'} replace />
  // Mid "Switch Profile" (device still authenticated, no active profile yet)
  // should never fall back to the password form.
  if (deviceToken) return <Navigate to="/profiles" replace />
  return <Login />
}

function ProfilePickerRoute() {
  const { user, deviceToken, loading } = useAuth()
  useEffect(() => { setStatusBarForLightBg() }, [])
  if (loading) return <Loading />
  if (!deviceToken) return <Navigate to="/" replace />
  if (user?.role === 'admin') return <Navigate to="/dashboard" replace />
  return <ProfilePicker />
}

function DashboardRoute() {
  const { user, loading, profileEntered } = useAuth()
  // Guardian/kid dashboards have a colorful gradient navbar (brand theme);
  // admin's is a plain light background, same as everything else.
  useEffect(() => {
    if (user?.role === 'guardian' || user?.role === 'kid') setStatusBarForBrandBg()
    else setStatusBarForLightBg()
  }, [user?.role])
  // The push token is device-level (Netflix-style shared device), so it's
  // re-registered for whichever profile just became active -- that's who
  // the backend will notify on the next chore completion/approval.
  useEffect(() => {
    if (profileEntered && (user?.role === 'guardian' || user?.role === 'kid')) {
      registerForPushNotifications()
    }
  }, [profileEntered, user?.role])
  if (loading) return <Loading />
  if (!user) return <Navigate to="/" replace />
  // Admin has no family/profile concept — every other role must pick a
  // profile (even "continue as me") before reaching its dashboard.
  if (user.role !== 'admin' && !profileEntered) return <Navigate to="/profiles" replace />
  if (user.role === 'admin')  return <AdminDashboard />
  // Shared by both roles so TipOfTheDayModal can always safely call
  // useTour() (to avoid stacking on top of a guided tour) even though only
  // guardians have a tour defined today -- a future kid tour just needs its
  // own FirstRunPrompt added here, no engine changes.
  if (user.role === 'guardian' || user.role === 'kid') return (
    <TourProvider userId={user.id}>
      <TipOfTheDayModal user={user} />
      {user.role === 'guardian' && <FirstRunPrompt userId={user.id} tourId="guardianOnboarding" />}
      <TourOverlay userId={user.id} />
      {user.role === 'guardian' ? <GuardianDashboard /> : <KidDashboard />}
    </TourProvider>
  )
  return <div className="loading-text">Unknown role: {user.role}</div>
}

// Tapping a chore push notification (app backgrounded or killed) should just
// bring the user to their dashboard, where the completed/approved chore is
// visible -- deep-linking into a specific tab isn't worth the complexity.
//
// Deferred until the user is actually signed in: importing
// @capacitor-firebase/messaging triggers Firebase's own network
// initialization (talking to firebaseinstallations.googleapis.com), and
// doing that unconditionally on every cold launch -- before the login
// screen even renders -- was found to stall the native bridge badly enough
// to leave the splash screen stuck forever. There's nothing to listen for
// before login anyway, since a tapped notification's target route requires
// being authenticated.
function PushNotificationTapHandler() {
  const { user } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    if (!user) return
    addNotificationTapListener(() => navigate('/dashboard'))
  }, [navigate, user])
  return null
}

// Overlays LockScreen on top of whatever route is currently rendered,
// rather than a route of its own -- an inactivity lock can happen on any
// screen and has to cover it in place, not navigate away from it.
function LockScreenGate() {
  const { locked } = useAuth()
  return locked ? <LockScreen /> : null
}

export default function App() {
  useEffect(() => { hideSplashScreen() }, [])
  return (
    <BrowserRouter>
      <AuthProvider>
        <PushNotificationTapHandler />
        <AppDownloadBanner />
        <LockScreenGate />
        <Routes>
          <Route path="/"           element={<LoginRoute />} />
          <Route path="/blog"       element={<Blogs />} />
          <Route path="/blog/:slug" element={<Blogs />} />
          <Route path="/about"      element={<AboutPage />} />
          <Route path="/privacy"    element={<PrivacyPolicyPage />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route path="/activate"       element={<ActivatePage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/coguardian-invite" element={<CoGuardianInvitePage />} />
          <Route path="/unsubscribe" element={<UnsubscribePage />} />
          <Route path="/profiles"  element={<ProfilePickerRoute />} />
          <Route path="/dashboard" element={<DashboardRoute />} />
          <Route path="*"           element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
