export interface SetupDraftState {
  connectionUrl: string
  definitionVersion: number
  testedVersion: number | null
  testedOk: boolean | null
  activated: boolean
}

/** A setup flow may never bypass a real, current-version Connection test. */
export function canReviewSetup(state: SetupDraftState): boolean {
  return Boolean(state.connectionUrl) && state.testedOk === true && state.testedVersion === state.definitionVersion && !state.activated
}

/** The direct path remains deliberate: a current real test and one grant are required. */
export function canActivateDirectSetup(state: Pick<SetupDraftState, 'definitionVersion' | 'testedVersion' | 'testedOk' | 'activated'>, directAgentIds: readonly string[], memberAcknowledged: boolean, requiresMemberAcknowledgement: boolean): boolean {
  return !state.activated
    && state.testedOk === true
    && state.testedVersion === state.definitionVersion
    && directAgentIds.length > 0
    && (!requiresMemberAcknowledgement || memberAcknowledged)
}

/** Do not keep a protected URL in client state after any completed exit. */
export function clearConnectionDraft<T extends SetupDraftState>(state: T): T {
  return { ...state, connectionUrl: '' }
}
