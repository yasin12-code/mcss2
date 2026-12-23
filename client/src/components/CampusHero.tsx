import { memo } from 'react'
import Provably from './ui/provably'

export default memo(function CampusHero() {
  return <Provably
    brand={{ name: 'MCSS', href: '#top' }}
    navLinks={[
      { label: 'Students', href: '#student' },
      { label: 'Class reps', href: '#cr' },
      { label: 'Teachers', href: '#teacher' },
      { label: 'Admin', href: '#admin' }
    ]}
    navCta={{ label: 'Sign in', href: '#login' }}
    copy={{
      eyebrow: 'Makeup class scheduling',
      lines: ['Get classes', 'back'],
      lastWord: 'on track.',
      subtext: 'Find a free room, confirm a makeup class and see your updated timetable in one place.'
    }}
    links={{
      explore: { label: 'Open my portal', href: '#login' },
      howItWorks: { label: 'Create account', href: '#signup' }
    }}
    toggle={{ label: 'Preview class confirmation', hint: { pointer: 'Click to confirm', touch: 'Tap to confirm' } }}
    stats={{ value: 3, suffix: '', word: 'Classes', states: { off: 'requested', on: 'confirmed' }, note: 'Sample weekly schedule' }}
    credentials={[
      { title: 'Web Technology', recipient: 'SE-02', accent: '#5a4ff0', icon: 'pen', skills: ['Mon \u00b7 10 AM', 'Room 204'] },
      { title: 'Data Analysis', recipient: 'CS-01', accent: '#3d6ff0', icon: 'chart', skills: ['Tue \u00b7 9 AM', 'Lab 02'] },
      { title: 'Technical Writing', recipient: 'SE-01', accent: '#a24ee8', icon: 'type', skills: ['Fri \u00b7 11 AM', 'Room 312'] }
    ]}
    certificate={{
      kicker: 'Sample booking', type: 'Makeup class', sampleLabel: 'Sample booking',
      demoNote: 'Preview only. Sign in for your own timetable.',
      recipientLabel: 'Section', recipientNote: 'sample section',
      status: { on: 'Confirmed', off: 'Pending' },
      statusDetail: { on: 'Room and time confirmed for this example.', off: 'Use the switch to preview a confirmed class.' },
      hover: 'View booking', share: { idle: 'Copy preview link', done: 'Link copied', locked: 'Confirm to share' },
      tilt: { rest: 9, verified: 4, hover: 0 }
    }}
    statusBadge={{
      off: 'ROOM REQUESTED', on: 'CLASS CONFIRMED', tail: 'MAKEUP SCHEDULE',
      stampTilt: -6, hint: 'How it works',
      back: { title: 'Booking a class', text: 'Teachers request a class. Reps reserve a room. Students see the confirmed time.', action: 'Back' }
    }}
  />
})
