import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { api } from '../api.js'
import { useTour } from '../tour/TourContext.jsx'
import { HowItWorksModal, UserAgreementModal } from './Login.jsx'

export default function HamburgerMenu({ tab, setTab, role, onLogout, onSwitchProfile }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, right: 0 })
  const [unreadCount, setUnreadCount] = useState(0)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 640)
  const [showHowItWorks, setShowHowItWorks] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  // Collapsed by default, same as the "Help & resources" / "Account"
  // groupings sketched for this menu -- once opened in a session they stay
  // open (not reset on every menu close), which also lets the guided tour's
  // "account-section-header" autoClick short-circuit on a revisit the same
  // way its other autoClick steps already do.
  const [helpOpen, setHelpOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const btnRef  = useRef(null)
  const dropRef = useRef(null)
  const navigate = useNavigate()
  const { startTour } = useTour()

  // Tabs that live only in this menu (no bottom-nav button of their own) --
  // used just to decide whether the hamburger button itself should wear the
  // "active" look when one of them is the current tab.
  const menuTabIds = role === 'guardian'
    ? ['admin', 'refer', 'messages', 'help', 'contact']
    : ['messages', 'help', 'contact', 'settings']

  const isMenuTab   = menuTabIds.includes(tab)
  const accent      = role === 'guardian' ? '#0d9488' : '#059669'
  const accentBg    = role === 'guardian' ? '#f0fdfa' : '#f0fdf4'
  const activeClass = role === 'guardian' ? ' active guardian' : ' active kid'

  // getBoundingClientRect() is already relative to the visual viewport.
  // We must NOT add visualViewport.offsetTop — that would double-count scroll.
  // Use visualViewport.width (not window.innerWidth) for accurate mobile width.
  const computePos = useCallback(() => {
    if (!btnRef.current) return
    const r  = btnRef.current.getBoundingClientRect()
    const vw = window.visualViewport?.width ?? window.innerWidth
    setPos({ top: r.bottom + 6, right: vw - r.right })
  }, [])

  function handleToggle() {
    if (!open) {
      // Compute immediately, then recompute after paint in case the first
      // measurement is stale (common on iOS Safari after orientation change)
      computePos()
      requestAnimationFrame(computePos)
    }
    setOpen(v => !v)
  }

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Close whenever the active tab changes, however it changed -- not just
  // from clicking a menu item (which already closes it inline below), but
  // also from any other navigation source, so a stale open dropdown never
  // lingers over different content.
  useEffect(() => { setOpen(false) }, [tab])

  // Re-sync position on visual-viewport resize/scroll (rotation, zoom, soft-keyboard)
  useEffect(() => {
    if (!open || isMobile) return
    const vv = window.visualViewport
    if (vv) {
      vv.addEventListener('resize', computePos)
      vv.addEventListener('scroll', computePos)
    }
    window.addEventListener('resize', computePos)
    return () => {
      if (vv) {
        vv.removeEventListener('resize', computePos)
        vv.removeEventListener('scroll', computePos)
      }
      window.removeEventListener('resize', computePos)
    }
  }, [open, computePos])

  // Close on click/tap outside both button and dropdown
  useEffect(() => {
    if (!open) return
    function onDown(e) {
      const inBtn  = btnRef.current  && btnRef.current.contains(e.target)
      const inDrop = dropRef.current && dropRef.current.contains(e.target)
      if (!inBtn && !inDrop) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
    }
  }, [open])

  // Close when the page behind it scrolls -- but not when the scroll is
  // inside the dropdown's own (now taller, with expandable sections)
  // scrollable list, which would otherwise close the menu the instant
  // someone scrolls down to reach a lower item.
  useEffect(() => {
    if (!open) return
    function close(e) {
      if (dropRef.current && dropRef.current.contains(e.target)) return
      setOpen(false)
    }
    window.addEventListener('scroll', close, true)
    return () => window.removeEventListener('scroll', close, true)
  }, [open])

  useEffect(() => {
    let active = true

    async function refreshUnread() {
      try {
        const data = await api.getContacts()
        const contacts = Array.isArray(data) ? data : []
        const count = contacts.reduce((sum, contact) => sum + (Number(contact.unread) || 0), 0)
        if (active) setUnreadCount(count)
      } catch {
        if (active) setUnreadCount(0)
      }
    }

    refreshUnread()
    const intervalId = window.setInterval(refreshUnread, 10000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  const hasNotification = unreadCount > 0
  const unreadLabel = unreadCount > 9 ? '9+' : String(unreadCount)

  // Mirrors each role's own bottom-nav tabs/labels/icons (see BottomNav usage
  // in GuardianDashboard.jsx / KidDashboard.jsx) -- this section exists so
  // every primary destination is still one tap away from the overflow menu
  // itself (handy on wider screens, or just as a second route to the same
  // tabs), not to introduce any new destinations.
  const quickAccessItems = role === 'guardian'
    ? [
        { id: 'home',   icon: '🏠', label: 'Home' },
        { id: 'chores', icon: '✅', label: 'Chores' },
        { id: 'learn',  icon: '🌱', label: 'Learn & Grow' },
        { id: 'kids',   icon: '👨‍👩‍👧', label: 'Kids' },
        { id: 'shop',   icon: '🛍️', label: 'Shop' },
      ]
    : [
        { id: 'home',   icon: '🏠', label: 'Home' },
        { id: 'chores', icon: '✅', label: 'Chores' },
        { id: 'wallet', icon: '👛', label: 'Wallet' },
        { id: 'shop',   icon: '🎁', label: 'Rewards' },
        { id: 'learn',  icon: '🌱', label: 'Learn & Grow' },
      ]

  const helpItems = [
    { id: 'help',          icon: '❓', label: 'Help' },
    { id: 'contact',       icon: '📩', label: 'Contact Us' },
    { id: 'how-it-works',  icon: 'ℹ️', label: 'How It Works' },
    ...(role === 'guardian' ? [{ id: 'guided-tour', icon: '🧭', label: 'Guided Tour' }] : []),
    { id: 'blog',          icon: '📖', label: 'Blog' },
  ]

  const accountItems = role === 'guardian'
    ? [
        { id: 'refer',  icon: '🎁', label: 'Refer & Earn' },
        { id: 'terms',  icon: '📋', label: 'Terms of Use' },
        ...(onLogout ? [{ id: 'logout', icon: '🚪', label: 'Sign Out' }] : []),
      ]
    : [
        { id: 'settings', icon: '⚙️', label: 'Settings' },
        { id: 'terms',    icon: '📋', label: 'Terms of Use' },
        ...(onLogout ? [{ id: 'logout', icon: '🚪', label: 'Sign Out' }] : []),
      ]

  const handleItemClick = (item) => {
    if (item.id === 'logout') {
      setOpen(false)
      onLogout?.()
      return
    }
    if (item.id === 'switch-profile') {
      setOpen(false)
      onSwitchProfile?.()
      return
    }
    if (item.id === 'how-it-works') {
      setOpen(false)
      setShowHowItWorks(true)
      return
    }
    if (item.id === 'terms') {
      setOpen(false)
      setShowTerms(true)
      return
    }
    if (item.id === 'blog') {
      setOpen(false)
      navigate('/blog')
      return
    }
    if (item.id === 'guided-tour') {
      setOpen(false)
      startTour('guardianOnboarding')
      return
    }
    setTab(item.id)
    setOpen(false)
  }

  function Row({ item, mobile }) {
    const isTour = item.id === 'guided-tour'
    return (
      <button
        key={item.id}
        data-tour={`menu-item-${item.id}`}
        onClick={() => handleItemClick(item)}
        style={{
          width: '100%',
          textAlign: 'left',
          padding: mobile ? '14px 18px' : '12px 18px',
          background: isTour ? '#f5f3ff' : tab === item.id ? accentBg : 'white',
          border: 'none',
          cursor: 'pointer',
          color: isTour ? '#6d28d9' : tab === item.id ? accent : '#334155',
          fontWeight: isTour ? 700 : tab === item.id ? 700 : mobile ? 600 : 500,
          fontSize: mobile ? '0.95rem' : '0.93rem',
          display: 'flex',
          alignItems: 'center',
          gap: mobile ? 12 : 10,
        }}
      >
        <span style={{ fontSize: mobile ? '1.1rem' : '1.05rem' }}>{item.icon}</span>
        {item.label}
        {item.id === 'messages' && hasNotification && (
          <span style={{ marginLeft: 'auto', background: '#ef4444', color: 'white', borderRadius: 999, padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700, lineHeight: 1.2 }}>
            {unreadLabel}
          </span>
        )}
        {isTour && (
          <span style={{ marginLeft: 'auto', background: '#7c3aed', color: 'white', borderRadius: 999, padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700, lineHeight: 1.2 }}>
            ✨ Try it
          </span>
        )}
        {!isTour && tab === item.id && (
          <span style={{ marginLeft: 'auto', width: mobile ? 8 : 7, height: mobile ? 8 : 7, borderRadius: '50%', background: accent, flexShrink: 0 }} />
        )}
      </button>
    )
  }

  function SectionHeader({ label, dataTour, isOpen, onToggle, mobile }) {
    return (
      <button
        data-tour={dataTour}
        onClick={onToggle}
        style={{
          width: '100%',
          textAlign: 'left',
          padding: mobile ? '14px 18px' : '12px 18px',
          background: 'white',
          border: 'none',
          cursor: 'pointer',
          color: '#64748b',
          fontWeight: 700,
          fontSize: mobile ? '0.78rem' : '0.74rem',
          letterSpacing: '0.03em',
          textTransform: 'uppercase',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {label}
        <span style={{ fontSize: '0.75rem', color: '#94a3b8', transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.15s ease' }}>
          ▾
        </span>
      </button>
    )
  }

  function MenuContent({ mobile }) {
    return (
      <>
        <div style={{ padding: mobile ? '10px 18px 2px' : '10px 18px 2px', color: '#64748b', fontWeight: 700, fontSize: mobile ? '0.78rem' : '0.74rem', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
          Quick access
        </div>
        {quickAccessItems.map(item => <Row key={item.id} item={item} mobile={mobile} />)}

        <div style={{ borderTop: '1px solid #f1f5f9', margin: '4px 0' }} />
        {role === 'guardian' && <Row item={{ id: 'admin', icon: '🛡️', label: 'Admin Panel' }} mobile={mobile} />}
        <Row item={{ id: 'messages', icon: '💬', label: 'Messages' }} mobile={mobile} />
        {onSwitchProfile && <Row item={{ id: 'switch-profile', icon: '🔄', label: 'Switch Profile' }} mobile={mobile} />}

        <div style={{ borderTop: '1px solid #f1f5f9', margin: '4px 0' }} />
        <SectionHeader label="Help & resources" isOpen={helpOpen} onToggle={() => setHelpOpen(v => !v)} mobile={mobile} />
        {helpOpen && helpItems.map(item => <Row key={item.id} item={item} mobile={mobile} />)}

        <div style={{ borderTop: '1px solid #f1f5f9', margin: '4px 0' }} />
        <SectionHeader label="Account" dataTour="account-section-header" isOpen={accountOpen} onToggle={() => setAccountOpen(v => !v)} mobile={mobile} />
        {accountOpen && accountItems.map(item => <Row key={item.id} item={item} mobile={mobile} />)}
      </>
    )
  }

  const dropdown = open ? (
    isMobile ? (
      <div
        ref={dropRef}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 99999,
          background: 'white',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '12px 14px' }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setOpen(false)
            }}
            style={{ border: 'none', background: 'transparent', color: '#334155', width: 40, height: 40, borderRadius: '50%', fontSize: '1.2rem', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 0 8px' }}>
          <MenuContent mobile />
        </div>
      </div>
    ) : (
      <div
        ref={dropRef}
        style={{
          position: 'fixed',
          top: pos.top,
          right: pos.right,
          zIndex: 99999,
          background: 'white',
          borderRadius: 14,
          boxShadow: '0 12px 40px rgba(0,0,0,0.22), 0 2px 8px rgba(0,0,0,0.12)',
          minWidth: 220,
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          animation: 'fadeSlideDown 0.15s ease',
        }}
      >
        <MenuContent mobile={false} />
      </div>
    )
  ) : null

  return (
    <>
      <button
        ref={btnRef}
        className={`tab-btn${isMenuTab ? activeClass : ''}`}
        onClick={handleToggle}
        title="More"
        data-tour="hamburger-menu-button"
        style={{
          fontSize: '1.35rem',
          padding: '10px 16px',
          marginLeft: 'auto',
          flexShrink: 0,
          position: 'relative',
          color: 'white',
          background: 'linear-gradient(135deg, #0f766e, #0d9488)',
          border: '1px solid rgba(255,255,255,0.25)',
          boxShadow: '0 6px 16px rgba(13, 148, 136, 0.25)',
        }}
      >
        {open ? '✕' : '☰'}
        {hasNotification && (
          <span
            aria-label="New messages"
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#ef4444',
              border: '2px solid white',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.08)',
            }}
          />
        )}
      </button>

      {/* Portal renders dropdown directly into document.body —
          completely escapes any ancestor overflow, transform, or stacking context */}
      {createPortal(dropdown, document.body)}
      {showHowItWorks && <HowItWorksModal onClose={() => setShowHowItWorks(false)} />}
      {showTerms && <UserAgreementModal onClose={() => setShowTerms(false)} />}
    </>
  )
}
