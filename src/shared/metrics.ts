export const modelWirePath = '/api/dsh-general-enhancements/model-wire'

export interface WireSample {
  id: number
  attempt: string
  bytes: number
  sent: number
  uploadEnded: boolean
  ended: boolean
}

export interface ToolTokens {call: string; count: number}
export interface TokenReading {
  attempt: string
  finished: boolean
  reasoning: number
  text: number
  tools: ToolTokens[]
  profile?: string
}
