\version "2.26.0"

\header {
  title = "Puer natus in Bethlehem"
  composer = "Johann Sebastian Bach"
  opus = "BWV 603"
  source = "Wilhelm Rust (ed.), Bach-Gesellschaft Ausgabe, Band 25.2 (1878), pp. 6–7"
  copyright = "Public Domain"
  tagline = ##f
}

global = {
  \key g \dorian
  \time 3/2
}

staffdown = { \change Staff = "left" \stemUp }
staffup = { \change Staff = "right" \stemDown }

sopran = \new Voice {
  \global
  \voiceOne
  \partial 2 g'2 |
  g'1 g'2 |
  a'1 a'2 |
  bes'2 a'2 g'2 |
  f'1.\fermata |
  bes'1 c''2 |
  bes'1 a'!2 |
  bes'1\fermata bes'2 |
  bes'1 bes'2 |
  a'1 g'2 |
  g'1 fis'!2 |
  g'1\fermata g'2 |
  fis'!1 g'2 |
  a'1 a'2 |
  bes'1 a'2 |
  g'1 fis'!2 |
  g'1.\fermata \bar "|."
}

alt = \new Voice {
  \global
  \voiceTwo
  \partial 2 g'8 f' g' f' |
  ees'!2~ ees'8 d' ees' d' ees' d' ees' f' |
  d'4. e'8 fis'! e' fis' e' fis' g' e' fis' |
  g'4 g'2 f'!4 ees'!8 d' ees' d' |
  c'2 r8 f a c' f' ees'! f' ees' |
  f'8 ees'! f' ees' d' ees' c' d' ees'2 |
  r8 d' f' aes'! g' f' g' f' ees'! d' ees' c' |
  d'2~ d'8 c' d' c' d' c' ees'! d' |
  c'4. d'8 e'! f' e' g' fis'! g' fis' g' |
  a'4. g'8 fis'! e'! fis' d' g'2 |
  d'8 c' d' c' bes4 ees'!4~ ees'8 ees' d' c' |
  bes8 \staffdown d g bes \staffup d' c' d' c' bes a bes g |
  a8 \staffdown ees! a c' \staffup ees'! d' ees' d' c' bes c' bes |
  a8 \staffdown d fis! a \staffup d' c' d' c' d' c' d' c' |
  bes8 \staffdown g bes d' \staffup g' f' g' f' ees'! d' e'! fis'! |
  g'8 f'! g' f' ees'! d' ees'4 d'2 |
  d'1. \bar "|."
}

tenor = \new Voice {
  \global
  \voiceOne
  \partial 2 bes4 b!4 |
  c'8 c e g c' bes! c' bes c' bes c' a |
  a8 d fis! a d' c' d' c' d' c' d' c' |
  bes8 d g bes d' c' d' c' bes a bes g |
  a8 f, a, c f ees! f ees f2~ |
  f8 bes, d f bes a bes a bes a bes a |
  bes2~ bes8 g bes d' c' bes c' a |
  f8 bes, d f bes a bes a bes a bes a |
  g8 c e! g c' bes c' bes c' bes a g |
  d'8 d fis! a d' c' d' c' d' c' d' c' |
  bes8 a bes a g fis! g a d c' bes a |
  \voiceTwo g4 r4 \oneVoice r8 g, a, bes, c bes, c a, |
  \voiceTwo c4 r4 \oneVoice r8 a, bes, c ees! d ees d |
  \voiceTwo ees!8 r8 r4 \oneVoice r8 a, d e! fis! e fis d |
  \voiceTwo g4 r4 \oneVoice r8 c ees! g c' bes c' d' |
  bes8 g bes d' c' bes c' bes c' bes c' a |
  b!8 g, b,! d \voiceTwo g d g a \voiceOne b!2 \bar "|."
}

tenorTwo = \new Voice {
  \global
  \voiceTwo
  \partial 2 s2 |
  s1.*15 |
  s2 \voiceOne g2~\fermata \voiceTwo g2\fermata \bar "|."
}

pedal = \new Voice {
  \global
  \clef bass
  \partial 2 r4 g4 |
  c4 c'2 bes4 a4 g4 |
  fis!4 d'2 c'4 bes4 a4 |
  g2 d2 ees!2 |
  ees,4 f2 ees!4 d4 c4 |
  bes,4 bes2 a4 g4 fis!4 |
  g4 d4 ees!4 c4 f4 f,4 |
  bes,4 bes2 a4 g4 f4 |
  e!4 c'2 bes4 a4 g4 |
  fis!4 d'2 c'4 bes4 a4 |
  g4 d4 ees!4 c4 d4 d,4 |
  g,4 bes,2 a,4 g,4 f,4 |
  ees,!4 c2 bes,4 a,4 g,4 |
  fis,!4 d2 c4 bes,4 a,4 |
  g,4 ees!2 d4 c4 d4 |
  ees!4 bes,4 c4 a,4 d4 d,4 |
  g,1.\fermata \bar "|."
}

\score {
  <<
    \new PianoStaff <<
      \new Staff = "right" { \clef treble << \sopran \alt >> }
      \new Staff = "left" { \clef bass << \tenor \tenorTwo >> }
    >>
    \new Staff = "pedal" { \pedal }
  >>
  \layout { }
}

\score {
  <<
    \new Staff = "sopran" { \set Staff.midiInstrument = "church organ" \sopran }
    \new PianoStaff <<
      \new Staff = "right" { \set Staff.midiInstrument = "church organ" \alt }
      \new Staff = "left" { \set Staff.midiInstrument = "church organ" s2 s1.*16 }
    >>
    \new Staff = "tenor" { \set Staff.midiInstrument = "church organ" \tenor }
    \new Staff = "tenorTwo" { \set Staff.midiInstrument = "church organ" \tenorTwo }
    \new Staff = "pedal" { \set Staff.midiInstrument = "church organ" \pedal }
  >>
  \midi {
    \tempo 2 = 48
  }
}
