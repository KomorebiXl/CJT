import type {
  Router,
  RouteLocationNormalized,
  ScRouteRecordRaw
} from 'vue-router'
import { useScopeStore } from '@/store/modules/scope-store'
import {
  getProjectIdFromRoute,
  useGenerateProcessRouterStore,
  useGenerateRoutesStore,
  mountProcessRoutes,
  removeProcessRoutes
} from '@/store/modules/router-store'
import { useUserStore } from '@/store/modules/user-store'
import { useTabsStore } from '@/store/modules/tabs-store'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import { useScConfirm } from '@/hooks/useScConfirmDialog'
import {
  PROCESS_PROJECT_ID_KEY,
  PROJECT_ID_KEY
} from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'
import {
  clearProcessProjectDetail,
  warmProcessProjectDetail
} from '@/utils/processProject'

/**
 * 项目流程作用域：进入/退出/切换的统一逻辑
 * 进入时快照常规上下文（权限、菜单、来源页）并替换为项目菜单与权限；
 * 退出时恢复快照并卸载流程路由。
 */
export const useProjectProcessScope = () => {
  const enterProjectProcessScope = async (
    to: RouteLocationNormalized,
    fromPath: string,
    router: Router
  ) => {
    const scopeStore = useScopeStore()
    const userStore = useUserStore()
    const generateStore = useGenerateRoutesStore()
    const processStore = useGenerateProcessRouterStore()

    // 仅当未处于项目流程作用域时压栈快照（常规作用域 → 项目流程作用域）
    if (!scopeStore.isProcessCurrent) {
      scopeStore.pushContext(scopeStore.snapshot(fromPath))
    }

    const projectId = getProjectIdFromRoute(to)
    sessionStorage.set(PROCESS_PROJECT_ID_KEY, projectId)
    scopeStore.processProjectId = projectId
    // 预热项目详情缓存，流程页统一从缓存读取（失败静默，页面读取时读穿透自愈）
    warmProcessProjectDetail(projectId)

    // 按项目刷新账号权限标识
    await userStore.refreshUserInfo(projectId)
    // 拉取项目菜单并挂载到 projectProcess 父路由
    const processRoutes = await processStore.generateProcessRouter(projectId)
    mountProcessRoutes(router, processRoutes)
    // 侧边栏切换为项目菜单（已带 /projectProcess 前缀）
    generateStore.setSidebarRouters(
      processStore.sidebarRouters as unknown as Array<ScRouteRecordRaw>
    )
  }

  /**
   * 退出项目流程作用域：恢复进入前的权限标识、subjectId、来源路径与侧边栏菜单，并卸载流程路由
   * @returns 进入前的来源页面路径，调用方可用于跳转；非流程作用域返回 null
   */
  const leaveProjectProcessScope = async (
    router: Router
  ): Promise<string | null> => {
    const scopeStore = useScopeStore()
    const userStore = useUserStore()
    const generateStore = useGenerateRoutesStore()

    if (!scopeStore.isProcessCurrent || !scopeStore.contexts.length) return null

    const projectId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
    if (!projectId || !(await prepareProjectExit(projectId))) return null

    const prev = scopeStore.popContext()
    if (!prev) return null

    userStore.setUserPermission(prev.roles, prev.permissions)
    if (prev.subjectId) {
      sessionStorage.set(PROJECT_ID_KEY, prev.subjectId)
    } else {
      sessionStorage.remove(PROJECT_ID_KEY)
    }
    sessionStorage.remove(PROCESS_PROJECT_ID_KEY)
    useAiTaskStore().clearForExit(projectId)
    scopeStore.processProjectId = ''
    scopeStore.setProcessProject(null)
    clearProcessProjectDetail()
    removeProcessRoutes(router)
    generateStore.setSidebarRouters(prev.sidebarRouters)
    // 清理残留的项目流程页标签，避免退出后点击标签 404
    useTabsStore().delProjectProcessViews()
    return prev.fromPath
  }

  /** 项目流程页内切换项目：不压栈/弹栈，仅替换项目 id、权限标识与流程菜单 */
  const switchProjectProcessScope = async (
    to: RouteLocationNormalized,
    router: Router
  ) => {
    const userStore = useUserStore()
    const generateStore = useGenerateRoutesStore()
    const processStore = useGenerateProcessRouterStore()
    const scopeStore = useScopeStore()

    const projectId = getProjectIdFromRoute(to)
    const previousId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
    if (previousId) {
      if (!(await prepareProjectExit(previousId))) return false
      useAiTaskStore().clearForExit(previousId)
    }
    sessionStorage.set(PROCESS_PROJECT_ID_KEY, projectId)
    scopeStore.processProjectId = projectId
    scopeStore.setProcessProject(null)
    // 切换项目后重取新项目详情缓存（同项目命中缓存时跳过）
    warmProcessProjectDetail(projectId)

    // 先卸载旧项目流程路由，再按新项目拉取并挂载
    removeProcessRoutes(router)
    await userStore.refreshUserInfo(projectId)
    const processRoutes = await processStore.generateProcessRouter(projectId)
    mountProcessRoutes(router, processRoutes)
    generateStore.setSidebarRouters(
      processStore.sidebarRouters as unknown as Array<ScRouteRecordRaw>
    )
    return true
  }

  /**
   * 关闭当前项目流程（Header 按钮调用）：退出作用域并跳回来源页
   */
  const closeProjectProcess = async (router: Router) => {
    // 统一走路由守卫，以便关闭按钮、菜单跳转和浏览器返回使用同一退出检查。
    const fromPath = useScopeStore().contexts.at(-1)?.fromPath
    if (fromPath) {
      await router.push(fromPath)
    }
  }

  return {
    enterProjectProcessScope,
    leaveProjectProcessScope,
    switchProjectProcessScope,
    closeProjectProcess
  }
}

const prepareProjectExit = (projectId: string) => {
  const { scConfirm } = useScConfirm()
  return useAiTaskStore().prepareExit(projectId, () =>
    scConfirm({
      title: '停止任务并退出项目流程',
      message:
        '当前项目有 AI 任务正在运行或等待清理。退出将停止任务，等待正在处理的项结束后作废本批结果，清理完成后再退出。是否继续？',
      confirmText: '停止并退出',
      cancelText: '留在当前流程'
    })
  )
}
