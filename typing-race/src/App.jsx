import { useEffect, useRef, useState } from 'react'
import { generatePassage } from './words.js'
import './App.css'

// Placeholder opponent data. NOT real Monkeytype stats.
const OPPONENT = { wpm: 70, accuracy: 96 }

function Header({ onToggleSettings }) {
  return (
    <header className="header">
      <h1 className="logo">Type Race</h1>
      <nav className="nav">
        <a href="#" className="nav-link active">Race</a>
        <button
          type="button"
          className="icon-button"
          onClick={onToggleSettings}
          aria-label="Settings"
          title="Settings"
        >
          ⚙
        </button>
      </nav>
    </header>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}

function ProgressBar({ percent, label }) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  )
}

// Pixel position for a spot in the passage. `position` can be a fraction:
// 3.5 means halfway through the 4th character, which is what makes movement smooth.
function caretPosition(chars, position) {
  const index = Math.min(Math.floor(position), chars.length - 1)
  const fraction = Math.min(1, position - index)
  const char = chars[index]
  return { x: char.offsetLeft + char.offsetWidth * fraction, y: char.offsetTop, height: char.offsetHeight }
}

function moveCaret(caret, { x, y, height }) {
  caret.style.transform = `translate(${x}px, ${y}px)`
  caret.style.height = `${height}px`
}

function Passage({ passage, typed, status, startTime, elapsed, paceWpm }) {
  const textRef = useRef(null)
  const userCaretRef = useRef(null)
  const paceCaretRef = useRef(null)

  // Move both carets once per screen frame. They're moved directly through refs,
  // so React doesn't have to re-render the whole passage 60 times a second.
  useEffect(() => {
    let frame
    function update() {
      const chars = textRef.current.children
      const seconds = status === 'racing' ? (Date.now() - startTime) / 1000 : elapsed
      const paceChars = (paceWpm * 5 * seconds) / 60 // 1 word = 5 characters
      moveCaret(userCaretRef.current, caretPosition(chars, typed.length))
      moveCaret(paceCaretRef.current, caretPosition(chars, paceChars))
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [passage, typed, status, startTime, elapsed, paceWpm])

  return (
    <div className="passage-box">
      <p className="passage" ref={textRef} aria-label="Passage to type">
        {passage.split('').map((char, i) => {
          let status = 'untyped'
          if (i < typed.length) status = typed[i] === char ? 'correct' : 'incorrect'
          return (
            <span key={i} className={status}>
              {char}
            </span>
          )
        })}
      </p>
      <div ref={paceCaretRef} className="caret pace-caret" aria-hidden="true" />
      <div ref={userCaretRef} className="caret user-caret" aria-hidden="true" />
    </div>
  )
}

function App() {
  const [wordCount, setWordCount] = useState(50)
  const [passage, setPassage] = useState(() => generatePassage(50))
  const [typed, setTyped] = useState('')
  const [status, setStatus] = useState('idle') // idle | racing | finished
  const [startTime, setStartTime] = useState(0)
  const [elapsed, setElapsed] = useState(0) // seconds
  const [showSettings, setShowSettings] = useState(false)
  const [mtStats, setMtStats] = useState(null) // real Monkeytype summary from our server
  const [mtError, setMtError] = useState('')
  const inputRef = useRef(null)

  // Load my real Monkeytype stats once, when the page opens.
  useEffect(() => {
    fetch('/api/stats')
      .then(async (res) => {
        const body = await res.json()
        if (!res.ok) throw new Error(body.error || 'Request failed')
        setMtStats(body)
      })
      .catch((err) => setMtError(err.message))
  }, [])

  // Tick the clock while racing.
  useEffect(() => {
    if (status !== 'racing') return
    const id = setInterval(() => setElapsed((Date.now() - startTime) / 1000), 200)
    return () => clearInterval(id)
  }, [status, startTime])

  // Get a fresh passage (shared by both players) and wait for the first keystroke.
  function resetRace(count) {
    setPassage(generatePassage(count))
    setTyped('')
    setElapsed(0)
    setStatus('idle')
  }

  function restart() {
    resetRace(wordCount)
    // The input is disabled after a finished race, so focus it after React re-enables it.
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  function handleChange(e) {
    const value = e.target.value.slice(0, passage.length)
    setTyped(value)

    // The first character typed starts the race.
    let start = startTime
    if (status === 'idle' && value.length > 0) {
      start = Date.now()
      setStartTime(start)
      setStatus('racing')
    }

    if (value.length === passage.length) {
      setElapsed((Date.now() - start) / 1000)
      setStatus('finished')
    }
  }

  // Simple local stats: 1 word = 5 characters.
  let correctChars = 0
  for (let i = 0; i < typed.length; i++) if (typed[i] === passage[i]) correctChars++
  const minutes = elapsed / 60
  const wpm = minutes > 0 ? Math.round(correctChars / 5 / minutes) : 0
  const accuracy = typed.length > 0 ? Math.round((correctChars / typed.length) * 100) : 100
  const progress = (typed.length / passage.length) * 100

  // Placeholder opponent progress: what a steady typist at OPPONENT.wpm would have typed.
  const opponent = mtStats
    ? { wpm: mtStats.avgWpm, accuracy: Math.round(mtStats.avgAccuracy) }
    : OPPONENT
  const opponentChars = opponent.wpm * 5 * minutes
  const opponentProgress = Math.min(100, (opponentChars / passage.length) * 100)

  return (
    <div className="app">
      <Header onToggleSettings={() => setShowSettings((s) => !s)} />

      {showSettings && (
        <section className="settings">
          <label>
            Words
            <select
              value={wordCount}
              onChange={(e) => {
                const count = Number(e.target.value)
                setWordCount(count)
                resetRace(count)
              }}
              disabled={status === 'racing'}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={75}>75</option>
            </select>
          </label>
        </section>
      )}

      <main className="main">
        <section className="panel">
          <h2 className="panel-title">My Monkeytype Stats</h2>
          <div className="stats">
            <Stat label="avg wpm" value={opponent.wpm} />
            <Stat label="accuracy" value={`${opponent.accuracy}%`} />
            {mtStats && <Stat label="consistency" value={`${Math.round(mtStats.avgConsistency)}%`} />}
            {mtStats && <Stat label="best wpm" value={mtStats.bestWpm} />}
          </div>
          <ProgressBar percent={opponentProgress} label="Opponent progress" />
          <p className="note">
            {mtStats
              ? `Average of my last ${mtStats.testCount} Monkeytype tests.`
              : mtError
                ? `Couldn't load real stats (${mtError}). Showing placeholder values.`
                : 'Loading my Monkeytype stats…'}
          </p>
        </section>

        <Passage
          passage={passage}
          typed={typed}
          status={status}
          startTime={startTime}
          elapsed={elapsed}
          paceWpm={opponent.wpm}
        />

        <input
          ref={inputRef}
          className="typing-input"
          type="text"
          value={typed}
          onChange={handleChange}
          disabled={status === 'finished'}
          autoFocus
          placeholder={status === 'finished' ? 'Press Restart to race again' : 'Start typing to begin…'}
          aria-label="Type the passage here"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onPaste={(e) => e.preventDefault()}
        />

        <section className="panel">
          <h2 className="panel-title">You</h2>
          <div className="stats">
            <Stat label="wpm" value={wpm} />
            <Stat label="accuracy" value={`${accuracy}%`} />
            <Stat label="progress" value={`${Math.round(progress)}%`} />
          </div>
          <ProgressBar percent={progress} label="Your progress" />
          {status === 'finished' && (
            <p className="result">
              Finished: {wpm} wpm vs {opponent.wpm} wpm{mtStats ? '' : ' (placeholder)'}.
            </p>
          )}
        </section>

        <div className="controls">
          <button type="button" className="button" onClick={restart}>
            Restart
          </button>
        </div>
      </main>
    </div>
  )
}

export default App
