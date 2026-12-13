import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"

import { AttributeRow } from "@/components/attribute-row"
import { GroupLabel } from "@/components/group-label"
import { StatusLabel } from "@/components/status-label"
import { SectionLinkRow } from "@/components/section-link-row"
import { Hint } from "@/components/hint"
import { ListGroupHeader } from "@/components/list-group-header"
import { ListHeader } from "@/components/list-header"
import { PanelHeader } from "@/components/panel-header"
import { TreeItem } from "@/components/tree-item"
import {
  pipelineLabel,
  formatCount,
  geometryBounds,
  groupsLabel,
  sectionLabel,
  sectionMatches,
  unionBounds,
  type SelectionGroup,
  summaryProgress,
} from "@/data/derive"
import {
  citedCount,
  PIPELINE_ROW,
  proposedEndsFor,
  valueWords,
} from "@/data/evidence"
import { useSectionDetail } from "@/data/detail-store"
import type { Geometry, Section, SectionLink } from "@/data/schema"
import { Button } from "@/components/ui/button"
import { disclosureKey, isActivate, moveRovingFocus } from "@/lib/roving"
import { cn } from "@/lib/utils"

import { AddToAgentMenu, useSelectionAttachments } from "../add-to-agent"
import { useSectionChanges } from "../pipeline-actions"
import {
  useCriteria,
  useRevealSection,
  usePanelGroups,
  useStudioData,
} from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { PipelineClaims } from "./pipeline-claims"
import { PipelineOnTheMap } from "../details/pipeline-on-the-map"

export function PropertiesPanel() {
  const groups = usePanelGroups()

  if (groups.length === 0) {
    return (
      <>
        <PanelHeader title="Nothing selected" divider />
        <Hint className="p-3">
          Select a row in the list, or a section on the map, to see its sections
          and which of their claims are cited.
        </Hint>
        <div className="flex-1" />
      </>
    )
  }
  return <SelectionProperties groups={groups} />
}

/**
 * The selection as a tree: every section of each pipeline touched, the
 * selected ones ticked. Several pipelines are listed one under the other.
 */
function SelectionProperties({ groups }: { groups: SelectionGroup[] }) {
  const w = useWords()
  const selectedSectionId = useStudio((s) => s.selectedSectionId)
  const selectedAttribute = useStudio((s) => s.selectedAttribute)
  const sectionPicked = useStudio((s) => s.sectionPicked)
  const expanded = useStudio((s) => s.expandedSectionIds)
  const selection = useStudio((s) => s.selection)
  const select = useStudio((s) => s.select)
  const focusSection = useStudio((s) => s.focusSection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const keepReading = useStudio((s) => s.keepReading)
  const selectAttribute = useStudio((s) => s.selectAttribute)
  const openCitation = useStudio((s) => s.openCitation)
  const toggleExpanded = useStudio((s) => s.toggleExpanded)
  const requestFit = useStudio((s) => s.requestFit)
  const treeRef = useRef<HTMLDivElement>(null)
  const attachments = useSelectionAttachments()
  const criteria = useCriteria()
  const { network, sectionById } = useStudioData()
  const [menuTargetIds, setMenuTargetIds] = useState<ReadonlySet<string>>(
    new Set()
  )
  // Pointing at a section's row marks its line on the map. The card of
  // basic facts shows on the map only (the owner, 2026-11-30): the row
  // already opens to every fact.
  const setPointedId = useStudio((s) => s.pointAt)
  useEffect(() => () => setPointedId(null), [setPointedId])
  const edit = useStudio((s) => s.edit)
  const pipelineById = new Map(network.pipelines.map((p) => [p.id, p]))
  // Only the one-click filters dim: they are about the section itself.
  const filtering = criteria.status !== "all" || criteria.needsDecision

  // Set when the tree itself changed the section in focus.
  const pickedInTree = useRef(false)

  // A section picked elsewhere (map, list, search, chat) comes to the top of
  // the tree, open, so its claims are in view, also when it is picked again
  // after the tree was scrolled. One picked in the tree only comes into
  // view: it should not jump away from the pointer.
  useEffect(() => {
    const fromTree = pickedInTree.current
    pickedInTree.current = false
    if (!selectedSectionId) return
    treeRef.current
      ?.querySelector(`[data-section="${CSS.escape(selectedSectionId)}"]`)
      ?.scrollIntoView({ block: fromTree ? "nearest" : "start" })
  }, [selectedSectionId, sectionPicked])
  // A tick that left the section in focus as it was must not carry over to
  // the next pick made elsewhere.
  useEffect(() => {
    pickedInTree.current = false
  })

  const multi = groups.length > 1
  const single = groups[0].summary
  const allSections = groups.flatMap((g) => g.summary.sections)
  const allIds = allSections.map((s) => s.id)
  const isChecked = (id: string) => selection.has(id)
  const sectionChanges = useSectionChanges()
  const checkedCount = selection.size
  const score =
    !multi && groups[0].whole && single.kind === "proposed"
      ? summaryProgress(single, "long")
      : undefined
  // A box changes the selection, so it offers the Agent, as on the map. The
  // panel keeps listing what it lists: reading is not selecting (B4).
  const check = (section: Section) => {
    pickedInTree.current = true
    toggleSelected([section.id])
    keepReading(allIds)
  }

  // Reading is not selecting: a click opens the section (or closes the one
  // being read) and marks it on the map. Only the boxes change the selection.
  const pick = (section: Section) => {
    if (section.id === selectedSectionId && expanded.has(section.id)) {
      toggleExpanded(section.id)
      return
    }
    pickedInTree.current = true
    focusSection(section.id)
    requestFit(geometryBounds(section.geometry))
  }

  const onSectionKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    section: Section
  ) => {
    const open = expanded.has(section.id)
    if (event.target !== event.currentTarget) return
    if (event.key === " ") {
      event.preventDefault()
      check(section)
    } else if (event.key === "Enter") {
      event.preventDefault()
      pick(section)
    } else {
      disclosureKey(event, open, () => toggleExpanded(section.id))
    }
  }

  const tabStop = allSections.some((s) => s.id === selectedSectionId)
    ? selectedSectionId
    : allSections[0]?.id

  const unnamed = !multi && single.pipeline?.name === null
  // One place for a pipeline's facts: here, above its sections, when one
  // pipeline is chosen (B6). An edition's group has none of its own.
  const ownFacts = multi ? null : (single.pipeline ?? null)

  return (
    <>
      <PanelHeader
        icon="line"
        title={
          multi ? (
            groupsLabel(
              groups.map((g) => g.summary),
              w
            )
          ) : unnamed ? (
            <StatusLabel status="unknown">Unknown name</StatusLabel>
          ) : (
            // An edition's group is named as its row in the list: the edition.
            single.label
          )
        }
        // A pipeline no source names says so, as its row in the list does, and
        // goes by its code. Anything else whose name is its code says it once.
        // An edition's group is no pipeline, and says so.
        meta={
          multi
            ? undefined
            : single.kind === "first-seen"
              ? `Not in a ${w.line}`
              : !unnamed && single.name === single.code
                ? undefined
                : (single.code ?? undefined)
        }
        divider
      >
        {/* Not a count: how sure the tool is of a proposed one, in full. */}
        {score && (
          <span className="shrink-0 type-ui-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {score}
          </span>
        )}
      </PanelHeader>
      {ownFacts && (
        <div
          role="group"
          aria-label={`Claims about ${single.name}`}
          className="shrink-0"
        >
          <ListHeader label={w.Line} selection={null} />
          <PipelineClaims pipeline={ownFacts} className="pl-3" />
          <PipelineOnTheMap pipelineId={ownFacts.id} />
        </div>
      )}
      {/* The one count of the panel: how many of its sections are selected
          (the owner, 2026-11-29: one count is enough). */}
      <ListHeader
        label="Sections"
        trailing={`${formatCount(checkedCount)} of ${formatCount(allIds.length)} selected`}
        selection={
          checkedCount === 0
            ? "unchecked"
            : checkedCount === allIds.length
              ? "checked"
              : "indeterminate"
        }
        selectionLabel="Select all sections"
        onSelectionChange={() => {
          select(checkedCount === allIds.length ? [] : allIds)
          keepReading(allIds)
        }}
      />
      <div
        ref={treeRef}
        role="tree"
        aria-label={
          multi ? "Sections of the selection" : `Sections of ${single.name}`
        }
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onKeyDown={moveRovingFocus}
        onPointerOver={(event) => {
          // A finger has no hover: a touch opens the section instead.
          const row =
            event.pointerType !== "touch" && event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-section]")
              : null
          setPointedId(row?.dataset.section ?? null)
        }}
        onPointerLeave={() => setPointedId(null)}
        // The rows move under the pointer: the mark would be on the wrong line.
        onScroll={() => setPointedId(null)}
      >
        {groups.map((group) => (
          <Fragment key={group.summary.id}>
            {multi && (
              <ListGroupHeader
                count={`${formatCount(group.sections.length)} of ${formatCount(group.summary.sections.length)} selected`}
              >
                {group.summary.name}
              </ListGroupHeader>
            )}
            {group.summary.sections.map((section) => {
              const open = expanded.has(section.id)
              const selected = section.id === selectedSectionId
              // Right click on a ticked row acts on the whole selection;
              // on an unticked row, on that row alone.
              const targetIds = isChecked(section.id) ? selection : null
              const targetSections = targetIds
                ? [...targetIds]
                    .map((id) => sectionById.get(id))
                    .filter((s): s is Section => s !== undefined)
                : [section]
              return (
                <Fragment key={section.id}>
                  <AddToAgentMenu
                    changes={[
                      // One section out of many, without unticking the rest.
                      ...(selection.size === 1 && isChecked(section.id)
                        ? []
                        : [
                            {
                              label: "Select only this",
                              onSelect: () => {
                                select([section.id])
                                keepReading(allIds)
                              },
                            },
                          ]),
                      ...sectionChanges(
                        isChecked(section.id) ? [...selection] : [section.id]
                      ),
                    ]}
                    items={
                      targetIds
                        ? attachments
                        : [
                            {
                              pipelineId: group.summary.id,
                              sectionIds: [section.id],
                            },
                          ]
                    }
                    edit={{
                      name: sectionLabel(section),
                      onEditOne: () =>
                        edit({
                          kind: "edit-sections",
                          sectionIds: [section.id],
                        }),
                      count: targetSections.length,
                      onEditAll: () =>
                        edit({
                          kind: "edit-sections",
                          sectionIds: targetSections.map((s) => s.id),
                        }),
                    }}
                    onOpenChange={(open) =>
                      setMenuTargetIds(
                        open
                          ? new Set(targetSections.map((s) => s.id))
                          : new Set()
                      )
                    }
                  >
                    <TreeItem
                      role="treeitem"
                      // Kept because its pipeline has a match; not one itself.
                      className={cn(
                        filtering &&
                          !sectionMatches(section, criteria) &&
                          "opacity-50"
                      )}
                      data-dimmed={
                        (filtering && !sectionMatches(section, criteria)) ||
                        undefined
                      }
                      aria-level={1}
                      aria-expanded={open}
                      aria-selected={selected}
                      data-roving
                      data-section={section.id}
                      tabIndex={section.id === tabStop ? 0 : -1}
                      name={sectionLabel(section)}
                      code={section.name === null ? null : section.code}
                      expanded={open}
                      selected={selected}
                      checked={isChecked(section.id)}
                      menuTarget={menuTargetIds.has(section.id)}
                      onCheck={() => check(section)}
                      trailing={null}
                      checkLabel={`Select ${sectionLabel(section)}`}
                      more={`More for ${sectionLabel(section)}`}
                      onToggle={() => toggleExpanded(section.id)}
                      toggleLabel={`Claims of ${sectionLabel(section)}`}
                      onClick={() => pick(section)}
                      onKeyDown={(event) => onSectionKeyDown(event, section)}
                    />
                  </AddToAgentMenu>
                  {open && (
                    <div
                      role="group"
                      aria-label={`Claims of ${sectionLabel(section)}`}
                    >
                      {(() => {
                        const pipeline = section.pipelineId
                          ? pipelineById.get(section.pipelineId)
                          : undefined
                        const proposed = section.proposedMemberships
                        const first = proposed[0]
                          ? pipelineById.get(proposed[0].pipelineId)
                          : undefined
                        const chosen =
                          selected && selectedAttribute === PIPELINE_ROW
                        const choose = () => {
                          selectAttribute(section.id, PIPELINE_ROW, true)
                          // In none and none proposed, the window says so.
                          openCitation(section.id, PIPELINE_ROW)
                        }
                        return (
                          <>
                            <AddToAgentMenu
                              items={[
                                {
                                  pipelineId: group.summary.id,
                                  sectionIds: [section.id],
                                },
                              ]}
                              changes={sectionChanges([section.id])}
                            >
                              <AttributeRow
                                role="treeitem"
                                aria-level={2}
                                aria-selected={chosen}
                                data-roving
                                tabIndex={-1}
                                label={w.Line}
                                more={`More for ${w.Line}`}
                                value={
                                  pipeline
                                    ? pipelineLabel(pipeline)
                                    : first
                                      ? `Not yet ${pipelineLabel(first)}'s`
                                      : null
                                }
                                proposals={pipeline ? 0 : proposed.length}
                                selected={chosen}
                                onOpen={choose}
                                onKeyDown={(event) => {
                                  if (isActivate(event)) {
                                    event.preventDefault()
                                    choose()
                                  }
                                }}
                              />
                            </AddToAgentMenu>
                          </>
                        )
                      })()}
                      <SectionClaimRows
                        section={section}
                        selected={selected}
                        selectedAttribute={selectedAttribute}
                        onChoose={(attribute, ends) => {
                          selectAttribute(section.id, attribute, true)
                          // A proposed end or cut is drawn on the map: bring
                          // the section and the line traced as gone into view.
                          const both = unionBounds([
                            geometryBounds(section.geometry),
                            ...ends.map((g) => geometryBounds(g)),
                          ])
                          if (ends.length > 0 && both) requestFit(both)
                        }}
                        onLeft={() =>
                          treeRef.current
                            ?.querySelector<HTMLElement>(
                              `[data-section="${CSS.escape(section.id)}"]`
                            )
                            ?.focus()
                        }
                      />
                    </div>
                  )}
                </Fragment>
              )
            })}
          </Fragment>
        ))}
      </div>
    </>
  )
}

/**
 * A section's links to other sections, under its facts, once its detail is
 * read (Figma section 30, board D). Read only: a row opens the other section.
 */
function OtherSections({ links }: { links: readonly SectionLink[] }) {
  const { sectionById } = useStudioData()
  const reveal = useRevealSection()
  const focusSection = useStudio((s) => s.focusSection)
  const requestFit = useStudio((s) => s.requestFit)
  const shown = links.flatMap((link) => {
    const other = sectionById.get(link.otherSectionId)
    return other ? [{ link, other }] : []
  })
  if (shown.length === 0) return null
  return (
    <div role="group" aria-label="Other sections">
      <GroupLabel className="pl-12.5">Other sections</GroupLabel>
      {shown.map(({ link, other }) => {
        const open = () => {
          reveal(other.id)
          focusSection(other.id)
          requestFit(geometryBounds(other.geometry))
        }
        return (
          <SectionLinkRow
            key={link.id}
            role="treeitem"
            aria-level={2}
            data-roving
            tabIndex={-1}
            relation={link.relation}
            name={other.name ?? other.code}
            code={other.code}
            proposed={link.status === "proposed"}
            onClick={open}
            onKeyDown={(event) => {
              if (isActivate(event)) {
                event.preventDefault()
                open()
              }
            }}
          />
        )
      })}
    </div>
  )
}

/**
 * The claim rows of one opened section. Values and the proposals waiting are
 * there at once; the number of sources comes with the section's detail, which
 * is read when the section is opened. Until then its place pulses. If it
 * cannot be read, this section says so and offers to try again; nothing else
 * on the screen changes.
 */
function SectionClaimRows({
  section,
  selected,
  selectedAttribute,
  onChoose,
  onLeft,
}: {
  section: Section
  selected: boolean
  selectedAttribute: string | null
  /** A row was chosen; `ends` are the lines traced as gone it brings into view. */
  onChoose: (attribute: string, ends: Geometry[]) => void
  onLeft: () => void
}) {
  const { status, detail, retry } = useSectionDetail(section)
  const edit = useStudio((s) => s.edit)
  const openCitation = useStudio((s) => s.openCitation)
  return (
    <>
      {section.values.map((value) => {
        const claim = detail?.claims.find(
          (c) => c.attribute === value.attribute
        )
        const chosen = selected && value.attribute === selectedAttribute
        const ends = proposedEndsFor(
          detail ? { ...section, ...detail } : section,
          value.attribute
        )
        const choose = () => {
          onChoose(
            value.attribute,
            ends.flatMap((end) => end.geometry ?? [])
          )
          // Every claim opens its window; an Unknown with nothing proposed
          // says so there and offers Edit and Ask (plan 008, 1.5).
          openCitation(section.id, value.attribute)
        }
        return (
          <AddToAgentMenu
            key={value.attribute}
            refs={[
              {
                kind: "claim",
                owner: "section",
                ownerId: section.id,
                attribute: value.attribute,
              },
            ]}
            edit={{
              name: sectionLabel(section),
              count: 1,
              onEditOne: () =>
                edit({ kind: "edit-sections", sectionIds: [section.id] }),
              onEditAll: () =>
                edit({ kind: "edit-sections", sectionIds: [section.id] }),
            }}
          >
            <AttributeRow
              role="treeitem"
              aria-level={2}
              aria-selected={chosen}
              data-roving
              tabIndex={-1}
              label={value.attribute}
              more={`More for ${value.attribute}`}
              value={
                value.value === null
                  ? null
                  : valueWords(value.attribute, value.value)
              }
              notice={value.notice}
              sources={citedCount(claim?.citations)}
              sourcesLoading={status === "loading"}
              proposals={
                value.proposals +
                proposedEndsFor(section, value.attribute).length
              }
              selected={chosen}
              onOpen={choose}
              onKeyDown={(event) => {
                if (isActivate(event)) {
                  event.preventDefault()
                  choose()
                } else if (event.key === "ArrowLeft") {
                  event.preventDefault()
                  onLeft()
                }
              }}
            />
          </AddToAgentMenu>
        )
      })}
      <OtherSections links={detail?.links ?? []} />
      {status === "failed" && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-border-subtle py-1.5 pr-3 pl-12.5"
        >
          <span className="flex-1 type-ui-xs text-muted-foreground">
            {detail
              ? "Could not read this section again."
              : "Could not read this section's sources."}
          </span>
          <Button variant="outline" size="xs" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
    </>
  )
}
