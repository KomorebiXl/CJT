import request from '@/utils/request'
import { createListAPI } from '@/utils/pageRequest'
import type { AiUserConfigStatusData } from '@/types/adminManagement/aiUserConfig'

const baseUrl = '/system/aiUserConfig'
export const getAiUserConfigListAPI = createListAPI<
  never,
  AiUserConfigStatusData
>(`${baseUrl}/list`)
export const resetAiUserConfigAPI = (userId: string) =>
  request.post<BaseResponse>({
    url: `${baseUrl}/reset`,
    data: { userId },
    needSubjectId: false
  })
