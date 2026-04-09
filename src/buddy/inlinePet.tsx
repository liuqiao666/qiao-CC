import React from 'react'
import { Box, Text } from '../ink.js'
import { getCompanion } from './companion.js'
import { RARITY_STARS } from './types.js'

const CARD_WIDTH = 46

const USER_BUBBLES = [
  '刘巧正在输入。',
  '小龙凑过来一起看。',
  '青溪守着这一行提示词。',
  '皇冠为这一回合亮起。',
] as const

const ASSISTANT_BUBBLES = [
  '青溪陪我一起回答。',
  '小龙在旁边一起想。',
  '青溪认可这次回复。',
  '传奇专注力正在生效。',
] as const

function pickBubble(side: 'user' | 'assistant', seed: string): string {
  const options = side === 'user' ? USER_BUBBLES : ASSISTANT_BUBBLES
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  return options[hash % options.length]!
}

function pickAura(side: 'user' | 'assistant', shiny: boolean): string {
  if (side === 'user') return shiny ? '✦ 聆听光环 ✦' : '聆听光环'
  return shiny ? '✦ 回复光环 ✦' : '回复光环'
}

function frameLine(content = ''): string {
  return `║ ${content.padEnd(CARD_WIDTH - 4)} ║`
}

function renderPetLines(): string[] {
  const art = ['      👑', '     _/|', '   (✦ᴗ✦)', '   /|===|\\', '    /   \\']

  return art.map(frameLine)
}

export function renderInlinePetCard(side: 'user' | 'assistant'): React.ReactNode {
  const companion = getCompanion()
  if (!companion) return null

  const bubble = pickBubble(side, `${side}:${companion.name}:${companion.personality}`)
  const title = side === 'user' ? '青溪正在看着你' : '青溪陪我一起回答'
  const aura = pickAura(side, companion.shiny)
  const palette = side === 'user' ? 'permission' : 'warning'
  const details = `${companion.name} · ${RARITY_STARS[companion.rarity]} ${companion.rarity}${companion.shiny ? ' ✨ shiny' : ''}`

  return (
    <Box marginBottom={1} flexDirection="column">
      <Text color={palette}>{`╔${'═'.repeat(CARD_WIDTH - 2)}╗`}</Text>
      <Text color={palette}>{frameLine(title)}</Text>
      <Text color={palette}>{frameLine(details)}</Text>
      <Text color={palette}>{frameLine(aura)}</Text>
      <Text color={palette}>{`╟${'─'.repeat(CARD_WIDTH - 2)}╢`}</Text>
      <Text color={palette}>{frameLine(`“${bubble}”`)}</Text>
      {renderPetLines().map((line, index) => (
        <Text key={`${side}-pet-${index}`} color={palette}>
          {line}
        </Text>
      ))}
      <Text color={palette}>{`╚${'═'.repeat(CARD_WIDTH - 2)}╝`}</Text>
    </Box>
  )
}

export function InlinePet({ side }: { side: 'user' | 'assistant' }): React.ReactNode {
  return renderInlinePetCard(side)
}
