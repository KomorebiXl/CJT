/** 仅管理员可见的掩码状态；重置只清除密钥，不代建或启用模型。 */
export type AiUserConfigStatusData = {
  userId: string
  userName: string
  nickName: string
  configured: boolean
  apiKeyMasked: string | null
  keyCount: number
  baseUrl: string | null
  updateTime: string | null
} & CommonTableData
