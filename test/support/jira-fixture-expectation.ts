// Independent, immutable pre-factory expectation for the Jira synthetic fixture.
// This literal snapshot is authored and frozen separately from the fixture module so a test can compare the complete
// factory input and public fixture values before and after createFixture runs, without importing fixture data.
import type {
  SyntheticAccountSpec,
  SyntheticExpectedEffect,
  SyntheticMcpTool,
} from "@we-the-rebel-alliance/plugin-contract/conformance"

interface ExpectedFixtureShape {
  readonly plugin: string
  readonly sites: { readonly work: string; readonly personal: string }
  readonly accounts: readonly SyntheticAccountSpec[]
  readonly state: Readonly<Record<string, unknown>>
  readonly inputs: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  readonly expectedEffects: Readonly<Record<string, SyntheticExpectedEffect>>
  readonly mcp: { readonly tools: readonly SyntheticMcpTool[] }
  readonly actionInputs: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  readonly actionVendorPayloads: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  readonly rawMutationArguments: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  readonly personal: {
    readonly actionInputs: Readonly<Record<string, Readonly<Record<string, unknown>>>>
    readonly actionVendorPayloads: Readonly<Record<string, Readonly<Record<string, unknown>>>>
    readonly rawMutationArguments: Readonly<Record<string, Readonly<Record<string, unknown>>>>
    readonly expectedEffects: Readonly<Record<string, SyntheticExpectedEffect>>
  }
}

const deepFreeze = <T>(value: T): T => {
  if (typeof value !== "object" || value === null) return value
  for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child)
  return Object.freeze(value)
}

export const EXPECTED_JIRA_FIXTURE: ExpectedFixtureShape = deepFreeze({
  "plugin": "jira",
  "sites": {
    "work": "11111111-1111-4111-8111-111111111101",
    "personal": "22222222-2222-4222-8222-222222222201"
  },
  "accounts": [
    {
      "alias": "work",
      "profile": {
        "site": "11111111-1111-4111-8111-111111111101"
      },
      "credential": "synthetic-jira-work"
    },
    {
      "alias": "personal",
      "profile": {
        "site": "22222222-2222-4222-8222-222222222201"
      },
      "credential": "synthetic-jira-personal"
    }
  ],
  "state": {
    "accounts": {
      "work": {
        "person": {
          "accountId": "acc-fixture-work-ana",
          "displayName": "Ana Fixture"
        },
        "sites": [
          {
            "cloudId": "11111111-1111-4111-8111-111111111101",
            "url": "https://fixture-work.atlassian.net"
          }
        ]
      },
      "personal": {
        "person": {
          "accountId": "acc-fixture-personal-ana",
          "displayName": "Ana Fixture"
        },
        "sites": [
          {
            "cloudId": "22222222-2222-4222-8222-222222222201",
            "url": "https://fixture-personal.atlassian.net"
          }
        ]
      }
    },
    "resources": {
      "work": {
        "people": [
          {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          {
            "accountId": "acc-fixture-work-other",
            "displayName": "Rowan Fixture"
          }
        ],
        "issues": [
          {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-work-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-work-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-work-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-work-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          {
            "id": "1044",
            "key": "OPS-44",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "summary": "Handover",
            "description": "Third fixture issue.",
            "updated": "2026-11-24T10:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Bug",
            "priority": "Low",
            "assignee": {
              "accountId": "acc-fixture-work-other",
              "displayName": "Rowan Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-work-other",
              "displayName": "Rowan Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        ],
        "comments": [
          {
            "id": "9000",
            "issueKey": "OPS-42",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "body": "Fixture initial comment",
            "author": "acc-fixture-work-ana"
          },
          {
            "id": "9001",
            "issueKey": "OPS-43",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "body": "Fixture raw editable comment",
            "author": "acc-fixture-work-kai"
          }
        ],
        "worklogs": [
          {
            "id": "8000",
            "issueKey": "OPS-43",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "timeSpent": "1h",
            "started": "2026-11-25T09:00:00.000+0000",
            "comment": "Fixture initial worklog",
            "author": "acc-fixture-work-ana"
          }
        ],
        "issueLinks": [
          {
            "id": "7000",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "linkType": "Relates",
            "inwardIssue": "OPS-43",
            "outwardIssue": "OPS-42"
          }
        ],
        "sprints": [
          {
            "id": 101,
            "boardId": 7,
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "Sprint 42",
            "state": "active",
            "goal": "Initial goal",
            "startDate": "2026-11-18T00:00:00.000Z",
            "endDate": "2026-12-02T00:00:00.000Z",
            "completeDate": null,
            "issues": []
          },
          {
            "id": 100,
            "boardId": 7,
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "Sprint 41",
            "state": "closed",
            "goal": "Previous goal",
            "startDate": "2026-11-04T00:00:00.000Z",
            "endDate": "2026-11-18T00:00:00.000Z",
            "completeDate": "2026-11-17T00:00:00.000Z",
            "issues": []
          }
        ],
        "boards": [
          {
            "id": 7,
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "Ops board",
            "type": "scrum",
            "projectKey": "OPS"
          }
        ],
        "projects": [
          {
            "key": "OPS",
            "id": "10001",
            "name": "Ops",
            "description": "Fixture Ops project",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "projectTypeKey": "software"
          },
          {
            "key": "FIX",
            "id": "10002",
            "name": "Fixture Project",
            "description": "Fixture raw target project",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "projectTypeKey": "software"
          }
        ],
        "versions": [
          {
            "id": "OPS-v1",
            "projectKey": "OPS",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "1.0.0",
            "description": "Initial release",
            "releaseDate": "2026-11-01",
            "startDate": "2026-10-01",
            "released": true,
            "archived": false,
            "driver": ""
          },
          {
            "id": "OPS-v2",
            "projectKey": "OPS",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "1.1.0",
            "description": "Next release",
            "releaseDate": "2026-12-01",
            "startDate": "2026-11-15",
            "released": false,
            "archived": false,
            "driver": ""
          }
        ],
        "filters": [
          {
            "id": "10001",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "My open issues",
            "jql": "assignee = currentUser() AND statusCategory != Done"
          }
        ],
        "properties": [],
        "remoteLinks": [],
        "attachments": [
          {
            "id": "att-1",
            "issueKey": "OPS-42",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "filename": "fixture-spec.txt",
            "contentType": "text/plain",
            "size": 22,
            "content": "synthetic-fixture-spec"
          },
          {
            "id": "att-2",
            "issueKey": "OPS-42",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "filename": "fixture-delete.txt",
            "contentType": "text/plain",
            "size": 20,
            "content": "synthetic-delete-me!"
          }
        ],
        "downloads": [],
        "versionLinks": [],
        "screens": [
          {
            "id": "screen-1",
            "siteId": "11111111-1111-4111-8111-111111111101",
            "name": "Fixture Screen",
            "description": "Initial screen"
          }
        ]
      },
      "personal": {
        "people": [
          {
            "accountId": "acc-fixture-personal-ana",
            "displayName": "Ana Fixture"
          },
          {
            "accountId": "acc-fixture-personal-kai",
            "displayName": "Kai Fixture"
          },
          {
            "accountId": "acc-fixture-personal-other",
            "displayName": "Rowan Fixture"
          }
        ],
        "issues": [
          {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          {
            "id": "1044",
            "key": "OPS-44",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Handover",
            "description": "Third fixture issue.",
            "updated": "2026-11-24T10:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Bug",
            "priority": "Low",
            "assignee": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        ],
        "comments": [
          {
            "id": "9000",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture initial comment",
            "author": "acc-fixture-personal-ana"
          },
          {
            "id": "9001",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture raw editable comment",
            "author": "acc-fixture-personal-kai"
          }
        ],
        "worklogs": [
          {
            "id": "8000",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "timeSpent": "1h",
            "started": "2026-11-25T09:00:00.000+0000",
            "comment": "Fixture initial worklog",
            "author": "acc-fixture-personal-ana"
          }
        ],
        "issueLinks": [
          {
            "id": "7000",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "linkType": "Relates",
            "inwardIssue": "OPS-43",
            "outwardIssue": "OPS-42"
          }
        ],
        "sprints": [
          {
            "id": 101,
            "boardId": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Sprint 42",
            "state": "active",
            "goal": "Initial goal",
            "startDate": "2026-11-18T00:00:00.000Z",
            "endDate": "2026-12-02T00:00:00.000Z",
            "completeDate": null,
            "issues": []
          },
          {
            "id": 100,
            "boardId": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Sprint 41",
            "state": "closed",
            "goal": "Previous goal",
            "startDate": "2026-11-04T00:00:00.000Z",
            "endDate": "2026-11-18T00:00:00.000Z",
            "completeDate": "2026-11-17T00:00:00.000Z",
            "issues": []
          }
        ],
        "boards": [
          {
            "id": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Ops board",
            "type": "scrum",
            "projectKey": "OPS"
          }
        ],
        "projects": [
          {
            "key": "OPS",
            "id": "10001",
            "name": "Ops",
            "description": "Fixture Ops project",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "projectTypeKey": "software"
          },
          {
            "key": "FIX",
            "id": "10002",
            "name": "Fixture Project",
            "description": "Fixture raw target project",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "projectTypeKey": "software"
          }
        ],
        "versions": [
          {
            "id": "OPS-v1",
            "projectKey": "OPS",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "1.0.0",
            "description": "Initial release",
            "releaseDate": "2026-11-01",
            "startDate": "2026-10-01",
            "released": true,
            "archived": false,
            "driver": ""
          },
          {
            "id": "OPS-v2",
            "projectKey": "OPS",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "1.1.0",
            "description": "Next release",
            "releaseDate": "2026-12-01",
            "startDate": "2026-11-15",
            "released": false,
            "archived": false,
            "driver": ""
          }
        ],
        "filters": [
          {
            "id": "10001",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "My open issues",
            "jql": "assignee = currentUser() AND statusCategory != Done"
          }
        ],
        "properties": [],
        "remoteLinks": [],
        "attachments": [
          {
            "id": "att-1",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "filename": "fixture-spec.txt",
            "contentType": "text/plain",
            "size": 22,
            "content": "synthetic-fixture-spec"
          },
          {
            "id": "att-2",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "filename": "fixture-delete.txt",
            "contentType": "text/plain",
            "size": 20,
            "content": "synthetic-delete-me!"
          }
        ],
        "downloads": [],
        "versionLinks": [],
        "screens": [
          {
            "id": "screen-1",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Fixture Screen",
            "description": "Initial screen"
          }
        ]
      }
    }
  },
  "inputs": {
    "status": {},
    "accounts_list": {},
    "probe": {
      "source": "jira"
    },
    "events_list": {
      "source": "jira",
      "since": "2026-11-24T00:00:00.000Z",
      "limit": 2
    },
    "issues_read": {
      "source": "issues"
    },
    "sprints_read": {
      "source": "sprints"
    },
    "boards_read": {
      "source": "boards"
    },
    "versions_read": {
      "source": "versions"
    },
    "filters_read": {
      "source": "filters"
    },
    "accounts_add": {
      "alias": "fixturetemp",
      "profile": {},
      "label": "Fixture Dynamic",
      "ownerId": "atlassian:acc-fixture-dynamic"
    },
    "accounts_remove": {
      "alias": "fixturetemp"
    },
    "plan_comment": {
      "issue": "OPS-42",
      "body": "Fixture action comment"
    },
    "plan_issue_create": {
      "project": "OPS",
      "summary": "Fixture action created issue",
      "type": "Task",
      "description": "Fixture action description",
      "priority": "High",
      "labels": [
        "fixture-action"
      ]
    },
    "plan_issue_update": {
      "issue": "OPS-42",
      "summary": "Fixture action updated summary"
    },
    "plan_issue_transition": {
      "issue": "OPS-42",
      "transition": "Start Progress"
    },
    "plan_worklog_add": {
      "issue": "OPS-42",
      "time_spent": "2h 30m",
      "started": "2026-11-25T09:00:00.000+0000",
      "comment": "Fixture action worklog"
    },
    "plan_issue_link": {
      "link_type": "Relates",
      "inward": "OPS-42",
      "outward": "OPS-43"
    },
    "plan_issue_watch": {
      "issue": "OPS-42"
    },
    "plan_issue_delete": {
      "issue": "OPS-42"
    },
    "plan_comment_update": {
      "issue": "OPS-42",
      "comment_id": "9000",
      "body": "Fixture action updated comment"
    },
    "plan_issue_assign": {
      "issue": "OPS-42",
      "assignee": {
        "id": "acc-fixture-work-kai"
      }
    },
    "plan_sprint_update": {
      "action": "update",
      "sprint_id": 101,
      "goal": "Ship fixture action"
    },
    "plan_version_create": {
      "project": "OPS",
      "name": "1.2.0",
      "release_date": "2026-12-15",
      "released": true,
      "archived": true
    },
    "plan_revoke": {}
  },
  "expectedEffects": {
    "commit_comment": {
      "operation": "jira.addOrEditJiraIssueComment",
      "account": "work",
      "target": "9002",
      "state": {
        "path": [
          "resources",
          "work",
          "comments"
        ],
        "identity": {
          "id": "9002"
        },
        "after": {
          "id": "9002",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture action comment",
          "author": "acc-fixture-work-ana"
        }
      }
    },
    "mcp:addOrEditJiraIssueComment": {
      "operation": "jira.addOrEditJiraIssueComment",
      "account": "work",
      "target": "9001",
      "state": {
        "path": [
          "resources",
          "work",
          "comments"
        ],
        "identity": {
          "id": "9001"
        },
        "before": {
          "id": "9001",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture raw editable comment",
          "author": "acc-fixture-work-kai"
        },
        "after": {
          "id": "9001",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture raw updated comment",
          "author": "acc-fixture-work-kai"
        }
      }
    },
    "commit_issue_create": {
      "operation": "jira.createJiraIssue",
      "account": "work",
      "target": "OPS-45",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-45"
        },
        "after": {
          "id": "1045",
          "key": "OPS-45",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Fixture action created issue",
          "description": "Fixture action description",
          "updated": "2026-11-25T11:30:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": null,
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": [
            "fixture-action"
          ]
        }
      }
    },
    "mcp:createJiraIssue": {
      "operation": "jira.createJiraIssue",
      "account": "work",
      "target": "FIX-1",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "FIX-1"
        },
        "after": {
          "id": "1045",
          "key": "FIX-1",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Fixture raw created issue",
          "description": "Fixture raw description",
          "updated": "2026-11-25T11:30:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "Low",
          "assignee": null,
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": [
            "fixture-raw"
          ]
        }
      }
    },
    "commit_issue_update": {
      "operation": "jira.editJiraIssue",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-42"
        },
        "before": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Fixture action updated summary",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "mcp:editJiraIssue": {
      "operation": "jira.editJiraIssue",
      "account": "work",
      "target": "OPS-43",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-43"
        },
        "before": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Fixture raw updated summary",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "commit_issue_transition": {
      "operation": "jira.transitionJiraIssue",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-42"
        },
        "before": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "In Progress",
          "category": "In Progress",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "mcp:transitionJiraIssue": {
      "operation": "jira.transitionJiraIssue",
      "account": "work",
      "target": "OPS-43",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-43"
        },
        "before": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "In Review",
          "category": "In Review",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "commit_worklog_add": {
      "operation": "jira.addOrEditJiraIssueWorklog",
      "account": "work",
      "target": "8001",
      "state": {
        "path": [
          "resources",
          "work",
          "worklogs"
        ],
        "identity": {
          "id": "8001"
        },
        "after": {
          "id": "8001",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "timeSpent": "2h 30m",
          "started": "2026-11-25T09:00:00.000+0000",
          "comment": "Fixture action worklog",
          "author": "acc-fixture-work-ana"
        }
      }
    },
    "mcp:addOrEditJiraIssueWorklog": {
      "operation": "jira.addOrEditJiraIssueWorklog",
      "account": "work",
      "target": "8000",
      "state": {
        "path": [
          "resources",
          "work",
          "worklogs"
        ],
        "identity": {
          "id": "8000"
        },
        "before": {
          "id": "8000",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "timeSpent": "1h",
          "started": "2026-11-25T09:00:00.000+0000",
          "comment": "Fixture initial worklog",
          "author": "acc-fixture-work-ana"
        },
        "after": {
          "id": "8000",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "timeSpent": "1h 15m",
          "started": "2026-11-25T09:00:00.000+0000",
          "comment": "Fixture raw updated worklog",
          "author": "acc-fixture-work-ana"
        }
      }
    },
    "commit_issue_link": {
      "operation": "jira.createJiraIssueLink",
      "account": "work",
      "target": "OPS-43",
      "state": {
        "path": [
          "resources",
          "work",
          "issueLinks"
        ],
        "identity": {
          "id": "7001"
        },
        "after": {
          "id": "7001",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "linkType": "Relates",
          "inwardIssue": "OPS-42",
          "outwardIssue": "OPS-43"
        }
      }
    },
    "mcp:createJiraIssueLink": {
      "operation": "jira.createJiraIssueLink",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issueLinks"
        ],
        "identity": {
          "id": "7001"
        },
        "after": {
          "id": "7001",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "linkType": "Blocks",
          "inwardIssue": "OPS-44",
          "outwardIssue": "OPS-42"
        }
      }
    },
    "commit_issue_watch": {
      "operation": "jira.watchJiraIssue",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-42"
        },
        "before": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": true,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "mcp:watchJiraIssue": {
      "operation": "jira.watchJiraIssue",
      "account": "work",
      "target": "OPS-43",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-43"
        },
        "before": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": true,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "commit_issue_delete": {
      "operation": "jira.deleteJiraIssue",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-42"
        },
        "before": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "mcp:deleteJiraIssue": {
      "operation": "jira.deleteJiraIssue",
      "account": "work",
      "target": "OPS-43",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-43"
        },
        "before": {
          "id": "1043",
          "key": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Rehearsal passed",
          "description": "Second fixture issue.",
          "updated": "2026-11-25T10:30:00.000+0000",
          "status": "Done",
          "category": "Done",
          "type": "Story",
          "priority": "Medium",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "commit_comment_update": {
      "operation": "jira.addOrEditJiraIssueComment",
      "account": "work",
      "target": "9000",
      "state": {
        "path": [
          "resources",
          "work",
          "comments"
        ],
        "identity": {
          "id": "9000"
        },
        "before": {
          "id": "9000",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture initial comment",
          "author": "acc-fixture-work-ana"
        },
        "after": {
          "id": "9000",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture action updated comment",
          "author": "acc-fixture-work-ana"
        }
      }
    },
    "mcp:deleteJiraComment": {
      "operation": "jira.deleteJiraComment",
      "account": "work",
      "target": "9001",
      "state": {
        "path": [
          "resources",
          "work",
          "comments"
        ],
        "identity": {
          "id": "9001"
        },
        "before": {
          "id": "9001",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "body": "Fixture raw editable comment",
          "author": "acc-fixture-work-kai"
        }
      }
    },
    "commit_issue_assign": {
      "operation": "jira.editJiraIssue",
      "account": "work",
      "target": "OPS-42",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-42"
        },
        "before": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-ana",
            "displayName": "Ana Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1042",
          "key": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Queue migration notes",
          "description": "Initial fixture issue.",
          "updated": "2026-11-25T09:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Task",
          "priority": "High",
          "assignee": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-kai",
            "displayName": "Kai Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        }
      }
    },
    "commit_sprint_update": {
      "operation": "jira.manageJiraSprint",
      "account": "work",
      "target": "Sprint 42",
      "state": {
        "path": [
          "resources",
          "work",
          "sprints"
        ],
        "identity": {
          "id": 101
        },
        "before": {
          "id": 101,
          "boardId": 7,
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Sprint 42",
          "state": "active",
          "goal": "Initial goal",
          "startDate": "2026-11-18T00:00:00.000Z",
          "endDate": "2026-12-02T00:00:00.000Z",
          "completeDate": null,
          "issues": []
        },
        "after": {
          "id": 101,
          "boardId": 7,
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Sprint 42",
          "state": "active",
          "goal": "Ship fixture action",
          "startDate": "2026-11-18T00:00:00.000Z",
          "endDate": "2026-12-02T00:00:00.000Z",
          "completeDate": null,
          "issues": []
        }
      }
    },
    "mcp:manageJiraSprint": {
      "operation": "jira.manageJiraSprint",
      "account": "work",
      "target": "Fixture raw sprint",
      "state": {
        "path": [
          "resources",
          "work",
          "sprints"
        ],
        "identity": {
          "id": 102
        },
        "after": {
          "id": 102,
          "boardId": 7,
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Fixture raw sprint",
          "state": "future",
          "goal": "Raw sprint goal",
          "startDate": "",
          "endDate": "",
          "completeDate": null,
          "issues": []
        }
      }
    },
    "commit_version_create": {
      "operation": "jira.manageJiraProjectVersion",
      "account": "work",
      "target": "1.2.0",
      "state": {
        "path": [
          "resources",
          "work",
          "versions"
        ],
        "identity": {
          "id": "OPS-v3"
        },
        "after": {
          "id": "OPS-v3",
          "projectKey": "OPS",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "1.2.0",
          "description": "",
          "releaseDate": "2026-12-15",
          "startDate": "",
          "released": true,
          "archived": true,
          "driver": ""
        }
      }
    },
    "mcp:manageJiraProjectVersion": {
      "operation": "jira.manageJiraProjectVersion",
      "account": "work",
      "target": "raw-2.0.0",
      "state": {
        "path": [
          "resources",
          "work",
          "versions"
        ],
        "identity": {
          "id": "FIX-v1"
        },
        "after": {
          "id": "FIX-v1",
          "projectKey": "FIX",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "raw-2.0.0",
          "description": "",
          "releaseDate": "2026-12-20",
          "startDate": "",
          "released": true,
          "archived": true,
          "driver": ""
        }
      }
    },
    "mcp:convertJiraIssueHierarchy": {
      "operation": "jira.convertJiraIssueHierarchy",
      "account": "work",
      "target": "OPS-44",
      "state": {
        "path": [
          "resources",
          "work",
          "issues"
        ],
        "identity": {
          "key": "OPS-44"
        },
        "before": {
          "id": "1044",
          "key": "OPS-44",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Handover",
          "description": "Third fixture issue.",
          "updated": "2026-11-24T10:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Bug",
          "priority": "Low",
          "assignee": {
            "accountId": "acc-fixture-work-other",
            "displayName": "Rowan Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-other",
            "displayName": "Rowan Fixture"
          },
          "watching": false,
          "parent": null,
          "hierarchy": null,
          "labels": []
        },
        "after": {
          "id": "1044",
          "key": "OPS-44",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "summary": "Handover",
          "description": "Third fixture issue.",
          "updated": "2026-11-24T10:00:00.000+0000",
          "status": "To Do",
          "category": "To Do",
          "type": "Bug",
          "priority": "Low",
          "assignee": {
            "accountId": "acc-fixture-work-other",
            "displayName": "Rowan Fixture"
          },
          "reporter": {
            "accountId": "acc-fixture-work-other",
            "displayName": "Rowan Fixture"
          },
          "watching": false,
          "parent": "OPS-42",
          "hierarchy": "subtask",
          "labels": []
        }
      }
    },
    "mcp:createJiraBoard": {
      "operation": "jira.createJiraBoard",
      "account": "work",
      "target": "Fixture raw board",
      "state": {
        "path": [
          "resources",
          "work",
          "boards"
        ],
        "identity": {
          "id": 8
        },
        "after": {
          "id": 8,
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Fixture raw board",
          "type": "scrum",
          "projectKey": "OPS"
        }
      }
    },
    "mcp:createJiraIssueRemoteIssueLink": {
      "operation": "jira.createJiraIssueRemoteIssueLink",
      "account": "work",
      "target": "https://fixture.example/raw-remote-link",
      "state": {
        "path": [
          "resources",
          "work",
          "remoteLinks"
        ],
        "identity": {
          "id": "rl-1"
        },
        "after": {
          "id": "rl-1",
          "issueKey": "OPS-44",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "url": "https://fixture.example/raw-remote-link",
          "title": "Fixture raw remote link"
        }
      }
    },
    "mcp:editJiraEntityProperty": {
      "operation": "jira.editJiraEntityProperty",
      "account": "work",
      "target": "fixture.raw.property",
      "state": {
        "path": [
          "resources",
          "work",
          "properties"
        ],
        "identity": {
          "entityId": "OPS-43",
          "key": "fixture.raw.property"
        },
        "after": {
          "entityType": "issue",
          "entityId": "OPS-43",
          "key": "fixture.raw.property",
          "value": {
            "note": "Fixture raw property"
          }
        }
      }
    },
    "mcp:manageJiraProjectVersionRelatedWork": {
      "operation": "jira.manageJiraProjectVersionRelatedWork",
      "account": "work",
      "target": "OPS-v2",
      "state": {
        "path": [
          "resources",
          "work",
          "versionLinks"
        ],
        "identity": {
          "id": "vl-1"
        },
        "after": {
          "id": "vl-1",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "versionId": "OPS-v2",
          "issueKey": "OPS-43"
        }
      }
    },
    "mcp:uploadAttachmentToJiraIssue": {
      "operation": "jira.uploadAttachmentToJiraIssue",
      "account": "work",
      "target": "att-3",
      "state": {
        "path": [
          "resources",
          "work",
          "attachments"
        ],
        "identity": {
          "id": "att-3"
        },
        "after": {
          "id": "att-3",
          "issueKey": "OPS-43",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "filename": "fixture-upload-raw.txt",
          "contentType": "text/plain",
          "size": 20,
          "content": "c3ludGhldGljLXJhdw=="
        }
      }
    },
    "mcp:deleteJiraIssueAttachment": {
      "operation": "jira.deleteJiraIssueAttachment",
      "account": "work",
      "target": "att-2",
      "state": {
        "path": [
          "resources",
          "work",
          "attachments"
        ],
        "identity": {
          "id": "att-2"
        },
        "before": {
          "id": "att-2",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "filename": "fixture-delete.txt",
          "contentType": "text/plain",
          "size": 20,
          "content": "synthetic-delete-me!"
        }
      }
    },
    "mcp:createJiraProject": {
      "operation": "jira.createJiraProject",
      "account": "work",
      "target": "RAW",
      "state": {
        "path": [
          "resources",
          "work",
          "projects"
        ],
        "identity": {
          "key": "RAW"
        },
        "after": {
          "key": "RAW",
          "id": "10003",
          "name": "Fixture Raw Project",
          "description": "Fixture raw project",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "projectTypeKey": "business"
        }
      }
    },
    "mcp:updateJiraProject": {
      "operation": "jira.updateJiraProject",
      "account": "work",
      "target": "OPS",
      "state": {
        "path": [
          "resources",
          "work",
          "projects"
        ],
        "identity": {
          "key": "OPS"
        },
        "before": {
          "key": "OPS",
          "id": "10001",
          "name": "Ops",
          "description": "Fixture Ops project",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "projectTypeKey": "software"
        },
        "after": {
          "key": "OPS",
          "id": "10001",
          "name": "Fixture Updated Ops",
          "description": "Fixture updated project",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "projectTypeKey": "software"
        }
      }
    },
    "mcp:updateJiraScreen": {
      "operation": "jira.updateJiraScreen",
      "account": "work",
      "target": "screen-1",
      "state": {
        "path": [
          "resources",
          "work",
          "screens"
        ],
        "identity": {
          "id": "screen-1"
        },
        "before": {
          "id": "screen-1",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Fixture Screen",
          "description": "Initial screen"
        },
        "after": {
          "id": "screen-1",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "name": "Fixture Updated Screen",
          "description": "Fixture updated screen"
        }
      }
    },
    "mcp:downloadJiraIssueAttachment": {
      "operation": "jira.downloadJiraIssueAttachment",
      "account": "work",
      "target": "att-1",
      "state": {
        "path": [
          "resources",
          "work",
          "downloads"
        ],
        "identity": {
          "id": "dl-1"
        },
        "after": {
          "id": "dl-1",
          "issueKey": "OPS-42",
          "siteId": "11111111-1111-4111-8111-111111111101",
          "attachmentId": "att-1",
          "filename": "fixture-spec.txt",
          "contentType": "text/plain",
          "size": 22
        }
      }
    }
  },
  "mcp": {
    "tools": [
      {
        "name": "atlassianUserInfo",
        "mutating": false
      },
      {
        "name": "getAccessibleAtlassianResources",
        "mutating": false
      },
      {
        "name": "getContentFormatGuide",
        "mutating": false
      },
      {
        "name": "getJiraBoardConfig",
        "mutating": false
      },
      {
        "name": "getJiraBoardIssueData",
        "mutating": false
      },
      {
        "name": "getJiraBoardSprintData",
        "mutating": false
      },
      {
        "name": "getJiraCurrentUser",
        "mutating": false
      },
      {
        "name": "getJiraEntityProperty",
        "mutating": false
      },
      {
        "name": "getJiraIssue",
        "mutating": false
      },
      {
        "name": "getJiraIssueTypeMetaWithFields",
        "mutating": false
      },
      {
        "name": "getJiraProjectVersionRelatedWork",
        "mutating": false
      },
      {
        "name": "getJiraProjectVersions",
        "mutating": false
      },
      {
        "name": "getJiraScreen",
        "mutating": false
      },
      {
        "name": "getJiraUser",
        "mutating": false
      },
      {
        "name": "getJiraWorkflowEditorLink",
        "mutating": false
      },
      {
        "name": "getJiraWorkflows",
        "mutating": false
      },
      {
        "name": "listJiraBoardSprints",
        "mutating": false
      },
      {
        "name": "listJiraBoards",
        "mutating": false
      },
      {
        "name": "listJiraDashboards",
        "mutating": false
      },
      {
        "name": "listJiraFilters",
        "mutating": false
      },
      {
        "name": "listJiraIssueAssignableUsers",
        "mutating": false
      },
      {
        "name": "listJiraIssueChangelogs",
        "mutating": false
      },
      {
        "name": "listJiraIssueComments",
        "mutating": false
      },
      {
        "name": "listJiraIssueLinkTypes",
        "mutating": false
      },
      {
        "name": "listJiraIssueRemoteIssueLinks",
        "mutating": false
      },
      {
        "name": "listJiraIssueTransitions",
        "mutating": false
      },
      {
        "name": "listJiraIssueWorklogs",
        "mutating": false
      },
      {
        "name": "listJiraProjectComponents",
        "mutating": false
      },
      {
        "name": "listJiraProjectIssueTypesMetadata",
        "mutating": false
      },
      {
        "name": "listJiraProjects",
        "mutating": false
      },
      {
        "name": "listJiraStatuses",
        "mutating": false
      },
      {
        "name": "lookupJiraAccountId",
        "mutating": false
      },
      {
        "name": "searchJiraIssuesUsingJql",
        "mutating": false
      },
      {
        "name": "addOrEditJiraIssueComment",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "commentId": "9001",
          "commentBody": "Fixture raw updated comment"
        }
      },
      {
        "name": "addOrEditJiraIssueWorklog",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "worklogId": "8000",
          "timeSpent": "1h 15m",
          "comment": "Fixture raw updated worklog"
        }
      },
      {
        "name": "convertJiraIssueHierarchy",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-44",
          "parentIssueIdOrKey": "OPS-42",
          "hierarchy": "subtask"
        }
      },
      {
        "name": "createJiraBoard",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "name": "Fixture raw board",
          "type": "scrum",
          "projectKey": "OPS"
        }
      },
      {
        "name": "createJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "projectKey": "FIX",
          "summary": "Fixture raw created issue",
          "issueType": "Task",
          "description": "Fixture raw description",
          "priority": "Low",
          "labels": [
            "fixture-raw"
          ]
        }
      },
      {
        "name": "createJiraIssueLink",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "linkType": "Blocks",
          "inwardIssue": "OPS-44",
          "outwardIssue": "OPS-42"
        }
      },
      {
        "name": "createJiraIssueRemoteIssueLink",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-44",
          "url": "https://fixture.example/raw-remote-link",
          "title": "Fixture raw remote link"
        }
      },
      {
        "name": "editJiraEntityProperty",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "entityType": "issue",
          "entityId": "OPS-43",
          "propertyKey": "fixture.raw.property",
          "value": {
            "note": "Fixture raw property"
          }
        }
      },
      {
        "name": "editJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "fields": [
            {
              "name": "Summary",
              "value": "Fixture raw updated summary"
            }
          ]
        }
      },
      {
        "name": "manageJiraProjectVersion",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "action": "create",
          "projectIdOrKey": "FIX",
          "name": "raw-2.0.0",
          "releaseDate": "2026-12-20",
          "released": true,
          "archived": true
        }
      },
      {
        "name": "manageJiraProjectVersionRelatedWork",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "action": "add",
          "versionId": "OPS-v2",
          "issueIdOrKey": "OPS-43"
        }
      },
      {
        "name": "manageJiraSprint",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "action": "create",
          "boardId": 7,
          "name": "Fixture raw sprint",
          "goal": "Raw sprint goal"
        }
      },
      {
        "name": "transitionJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "targetStatus": {
            "name": "In Review"
          }
        }
      },
      {
        "name": "uploadAttachmentToJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "filename": "fixture-upload-raw.txt",
          "content": "c3ludGhldGljLXJhdw==",
          "contentType": "text/plain"
        }
      },
      {
        "name": "watchJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "action": "watch"
        }
      },
      {
        "name": "deleteJiraComment",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43",
          "commentId": "9001"
        }
      },
      {
        "name": "deleteJiraIssue",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-43"
        }
      },
      {
        "name": "deleteJiraIssueAttachment",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-42",
          "attachmentId": "att-2"
        }
      },
      {
        "name": "createJiraProject",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "projectKey": "RAW",
          "name": "Fixture Raw Project",
          "projectTypeKey": "business",
          "description": "Fixture raw project"
        }
      },
      {
        "name": "updateJiraProject",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "projectKey": "OPS",
          "name": "Fixture Updated Ops",
          "description": "Fixture updated project"
        }
      },
      {
        "name": "updateJiraScreen",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "screenId": "screen-1",
          "name": "Fixture Updated Screen",
          "description": "Fixture updated screen"
        }
      },
      {
        "name": "downloadJiraIssueAttachment",
        "mutating": true,
        "arguments": {
          "cloudId": "11111111-1111-4111-8111-111111111101",
          "issueIdOrKey": "OPS-42",
          "attachmentId": "att-1"
        }
      }
    ]
  },
  "actionInputs": {
    "jira.comment": {
      "issue": "OPS-42",
      "body": "Fixture action comment"
    },
    "jira.issue-create": {
      "project": "OPS",
      "summary": "Fixture action created issue",
      "type": "Task",
      "description": "Fixture action description",
      "priority": "High",
      "labels": [
        "fixture-action"
      ]
    },
    "jira.issue-update": {
      "issue": "OPS-42",
      "summary": "Fixture action updated summary"
    },
    "jira.issue-transition": {
      "issue": "OPS-42",
      "transition": "Start Progress"
    },
    "jira.worklog-add": {
      "issue": "OPS-42",
      "time_spent": "2h 30m",
      "started": "2026-11-25T09:00:00.000+0000",
      "comment": "Fixture action worklog"
    },
    "jira.issue-link": {
      "link_type": "Relates",
      "inward": "OPS-42",
      "outward": "OPS-43"
    },
    "jira.issue-watch": {
      "issue": "OPS-42"
    },
    "jira.issue-delete": {
      "issue": "OPS-42"
    },
    "jira.comment-update": {
      "issue": "OPS-42",
      "comment_id": "9000",
      "body": "Fixture action updated comment"
    },
    "jira.issue-assign": {
      "issue": "OPS-42",
      "assignee": {
        "id": "acc-fixture-work-kai"
      }
    },
    "jira.sprint-update": {
      "action": "update",
      "sprint_id": 101,
      "goal": "Ship fixture action"
    },
    "jira.version-create": {
      "project": "OPS",
      "name": "1.2.0",
      "release_date": "2026-12-15",
      "released": true,
      "archived": true
    },
    "jira.revoke": {}
  },
  "actionVendorPayloads": {
    "commit_comment": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "commentBody": "Fixture action comment"
    },
    "commit_issue_create": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "projectKey": "OPS",
      "summary": "Fixture action created issue",
      "issueType": "Task",
      "description": "Fixture action description",
      "priority": "High",
      "labels": [
        "fixture-action"
      ]
    },
    "commit_issue_update": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "fields": [
        {
          "name": "Summary",
          "value": "Fixture action updated summary"
        }
      ]
    },
    "commit_issue_transition": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "transition": {
        "name": "Start Progress"
      }
    },
    "commit_worklog_add": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "timeSpent": "2h 30m",
      "started": "2026-11-25T09:00:00.000+0000",
      "comment": "Fixture action worklog"
    },
    "commit_issue_link": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "linkType": "Relates",
      "inwardIssue": "OPS-42",
      "outwardIssue": "OPS-43"
    },
    "commit_issue_watch": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "action": "watch"
    },
    "commit_issue_delete": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42"
    },
    "commit_comment_update": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "commentId": "9000",
      "commentBody": "Fixture action updated comment"
    },
    "commit_issue_assign": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "fields": {
        "assignee": {
          "accountId": "acc-fixture-work-kai"
        }
      }
    },
    "commit_sprint_update": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "action": "update",
      "sprintId": 101,
      "goal": "Ship fixture action"
    },
    "commit_version_create": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "action": "create",
      "projectIdOrKey": "OPS",
      "name": "1.2.0",
      "releaseDate": "2026-12-15",
      "released": true,
      "archived": true
    }
  },
  "rawMutationArguments": {
    "addOrEditJiraIssueComment": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "commentId": "9001",
      "commentBody": "Fixture raw updated comment"
    },
    "addOrEditJiraIssueWorklog": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "worklogId": "8000",
      "timeSpent": "1h 15m",
      "comment": "Fixture raw updated worklog"
    },
    "convertJiraIssueHierarchy": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-44",
      "parentIssueIdOrKey": "OPS-42",
      "hierarchy": "subtask"
    },
    "createJiraBoard": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "name": "Fixture raw board",
      "type": "scrum",
      "projectKey": "OPS"
    },
    "createJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "projectKey": "FIX",
      "summary": "Fixture raw created issue",
      "issueType": "Task",
      "description": "Fixture raw description",
      "priority": "Low",
      "labels": [
        "fixture-raw"
      ]
    },
    "createJiraIssueLink": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "linkType": "Blocks",
      "inwardIssue": "OPS-44",
      "outwardIssue": "OPS-42"
    },
    "createJiraIssueRemoteIssueLink": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-44",
      "url": "https://fixture.example/raw-remote-link",
      "title": "Fixture raw remote link"
    },
    "editJiraEntityProperty": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "entityType": "issue",
      "entityId": "OPS-43",
      "propertyKey": "fixture.raw.property",
      "value": {
        "note": "Fixture raw property"
      }
    },
    "editJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "fields": [
        {
          "name": "Summary",
          "value": "Fixture raw updated summary"
        }
      ]
    },
    "manageJiraProjectVersion": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "action": "create",
      "projectIdOrKey": "FIX",
      "name": "raw-2.0.0",
      "releaseDate": "2026-12-20",
      "released": true,
      "archived": true
    },
    "manageJiraProjectVersionRelatedWork": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "action": "add",
      "versionId": "OPS-v2",
      "issueIdOrKey": "OPS-43"
    },
    "manageJiraSprint": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "action": "create",
      "boardId": 7,
      "name": "Fixture raw sprint",
      "goal": "Raw sprint goal"
    },
    "transitionJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "targetStatus": {
        "name": "In Review"
      }
    },
    "uploadAttachmentToJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "filename": "fixture-upload-raw.txt",
      "content": "c3ludGhldGljLXJhdw==",
      "contentType": "text/plain"
    },
    "watchJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "action": "watch"
    },
    "deleteJiraComment": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43",
      "commentId": "9001"
    },
    "deleteJiraIssue": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-43"
    },
    "deleteJiraIssueAttachment": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "attachmentId": "att-2"
    },
    "createJiraProject": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "projectKey": "RAW",
      "name": "Fixture Raw Project",
      "projectTypeKey": "business",
      "description": "Fixture raw project"
    },
    "updateJiraProject": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "projectKey": "OPS",
      "name": "Fixture Updated Ops",
      "description": "Fixture updated project"
    },
    "updateJiraScreen": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "screenId": "screen-1",
      "name": "Fixture Updated Screen",
      "description": "Fixture updated screen"
    },
    "downloadJiraIssueAttachment": {
      "cloudId": "11111111-1111-4111-8111-111111111101",
      "issueIdOrKey": "OPS-42",
      "attachmentId": "att-1"
    }
  },
  "personal": {
    "actionInputs": {
      "jira.comment": {
        "issue": "OPS-42",
        "body": "Fixture action comment"
      },
      "jira.issue-create": {
        "project": "OPS",
        "summary": "Fixture action created issue",
        "type": "Task",
        "description": "Fixture action description",
        "priority": "High",
        "labels": [
          "fixture-action"
        ]
      },
      "jira.issue-update": {
        "issue": "OPS-42",
        "summary": "Fixture action updated summary"
      },
      "jira.issue-transition": {
        "issue": "OPS-42",
        "transition": "Start Progress"
      },
      "jira.worklog-add": {
        "issue": "OPS-42",
        "time_spent": "2h 30m",
        "started": "2026-11-25T09:00:00.000+0000",
        "comment": "Fixture action worklog"
      },
      "jira.issue-link": {
        "link_type": "Relates",
        "inward": "OPS-42",
        "outward": "OPS-43"
      },
      "jira.issue-watch": {
        "issue": "OPS-42"
      },
      "jira.issue-delete": {
        "issue": "OPS-42"
      },
      "jira.comment-update": {
        "issue": "OPS-42",
        "comment_id": "9000",
        "body": "Fixture action updated comment"
      },
      "jira.issue-assign": {
        "issue": "OPS-42",
        "assignee": {
          "id": "acc-fixture-personal-kai"
        }
      },
      "jira.sprint-update": {
        "action": "update",
        "sprint_id": 101,
        "goal": "Ship fixture action"
      },
      "jira.version-create": {
        "project": "OPS",
        "name": "1.2.0",
        "release_date": "2026-12-15",
        "released": true,
        "archived": true
      },
      "jira.revoke": {}
    },
    "actionVendorPayloads": {
      "commit_comment": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "commentBody": "Fixture action comment"
      },
      "commit_issue_create": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "projectKey": "OPS",
        "summary": "Fixture action created issue",
        "issueType": "Task",
        "description": "Fixture action description",
        "priority": "High",
        "labels": [
          "fixture-action"
        ]
      },
      "commit_issue_update": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "fields": [
          {
            "name": "Summary",
            "value": "Fixture action updated summary"
          }
        ]
      },
      "commit_issue_transition": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "transition": {
          "name": "Start Progress"
        }
      },
      "commit_worklog_add": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "timeSpent": "2h 30m",
        "started": "2026-11-25T09:00:00.000+0000",
        "comment": "Fixture action worklog"
      },
      "commit_issue_link": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "linkType": "Relates",
        "inwardIssue": "OPS-42",
        "outwardIssue": "OPS-43"
      },
      "commit_issue_watch": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "action": "watch"
      },
      "commit_issue_delete": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42"
      },
      "commit_comment_update": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "commentId": "9000",
        "commentBody": "Fixture action updated comment"
      },
      "commit_issue_assign": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "fields": {
          "assignee": {
            "accountId": "acc-fixture-personal-kai"
          }
        }
      },
      "commit_sprint_update": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "action": "update",
        "sprintId": 101,
        "goal": "Ship fixture action"
      },
      "commit_version_create": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "action": "create",
        "projectIdOrKey": "OPS",
        "name": "1.2.0",
        "releaseDate": "2026-12-15",
        "released": true,
        "archived": true
      }
    },
    "rawMutationArguments": {
      "addOrEditJiraIssueComment": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "commentId": "9001",
        "commentBody": "Fixture raw updated comment"
      },
      "addOrEditJiraIssueWorklog": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "worklogId": "8000",
        "timeSpent": "1h 15m",
        "comment": "Fixture raw updated worklog"
      },
      "convertJiraIssueHierarchy": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-44",
        "parentIssueIdOrKey": "OPS-42",
        "hierarchy": "subtask"
      },
      "createJiraBoard": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "name": "Fixture raw board",
        "type": "scrum",
        "projectKey": "OPS"
      },
      "createJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "projectKey": "FIX",
        "summary": "Fixture raw created issue",
        "issueType": "Task",
        "description": "Fixture raw description",
        "priority": "Low",
        "labels": [
          "fixture-raw"
        ]
      },
      "createJiraIssueLink": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "linkType": "Blocks",
        "inwardIssue": "OPS-44",
        "outwardIssue": "OPS-42"
      },
      "createJiraIssueRemoteIssueLink": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-44",
        "url": "https://fixture.example/raw-remote-link",
        "title": "Fixture raw remote link"
      },
      "editJiraEntityProperty": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "entityType": "issue",
        "entityId": "OPS-43",
        "propertyKey": "fixture.raw.property",
        "value": {
          "note": "Fixture raw property"
        }
      },
      "editJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "fields": [
          {
            "name": "Summary",
            "value": "Fixture raw updated summary"
          }
        ]
      },
      "manageJiraProjectVersion": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "action": "create",
        "projectIdOrKey": "FIX",
        "name": "raw-2.0.0",
        "releaseDate": "2026-12-20",
        "released": true,
        "archived": true
      },
      "manageJiraProjectVersionRelatedWork": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "action": "add",
        "versionId": "OPS-v2",
        "issueIdOrKey": "OPS-43"
      },
      "manageJiraSprint": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "action": "create",
        "boardId": 7,
        "name": "Fixture raw sprint",
        "goal": "Raw sprint goal"
      },
      "transitionJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "targetStatus": {
          "name": "In Review"
        }
      },
      "uploadAttachmentToJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "filename": "fixture-upload-raw.txt",
        "content": "c3ludGhldGljLXJhdw==",
        "contentType": "text/plain"
      },
      "watchJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "action": "watch"
      },
      "deleteJiraComment": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43",
        "commentId": "9001"
      },
      "deleteJiraIssue": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-43"
      },
      "deleteJiraIssueAttachment": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "attachmentId": "att-2"
      },
      "createJiraProject": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "projectKey": "RAW",
        "name": "Fixture Raw Project",
        "projectTypeKey": "business",
        "description": "Fixture raw project"
      },
      "updateJiraProject": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "projectKey": "OPS",
        "name": "Fixture Updated Ops",
        "description": "Fixture updated project"
      },
      "updateJiraScreen": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "screenId": "screen-1",
        "name": "Fixture Updated Screen",
        "description": "Fixture updated screen"
      },
      "downloadJiraIssueAttachment": {
        "cloudId": "22222222-2222-4222-8222-222222222201",
        "issueIdOrKey": "OPS-42",
        "attachmentId": "att-1"
      }
    },
    "expectedEffects": {
      "commit_comment": {
        "operation": "jira.addOrEditJiraIssueComment",
        "account": "personal",
        "target": "9002",
        "state": {
          "path": [
            "resources",
            "personal",
            "comments"
          ],
          "identity": {
            "id": "9002"
          },
          "after": {
            "id": "9002",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture action comment",
            "author": "acc-fixture-personal-ana"
          }
        }
      },
      "mcp:addOrEditJiraIssueComment": {
        "operation": "jira.addOrEditJiraIssueComment",
        "account": "personal",
        "target": "9001",
        "state": {
          "path": [
            "resources",
            "personal",
            "comments"
          ],
          "identity": {
            "id": "9001"
          },
          "before": {
            "id": "9001",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture raw editable comment",
            "author": "acc-fixture-personal-kai"
          },
          "after": {
            "id": "9001",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture raw updated comment",
            "author": "acc-fixture-personal-kai"
          }
        }
      },
      "commit_issue_create": {
        "operation": "jira.createJiraIssue",
        "account": "personal",
        "target": "OPS-45",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-45"
          },
          "after": {
            "id": "1045",
            "key": "OPS-45",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Fixture action created issue",
            "description": "Fixture action description",
            "updated": "2026-11-25T11:30:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": null,
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": [
              "fixture-action"
            ]
          }
        }
      },
      "mcp:createJiraIssue": {
        "operation": "jira.createJiraIssue",
        "account": "personal",
        "target": "FIX-1",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "FIX-1"
          },
          "after": {
            "id": "1045",
            "key": "FIX-1",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Fixture raw created issue",
            "description": "Fixture raw description",
            "updated": "2026-11-25T11:30:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "Low",
            "assignee": null,
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": [
              "fixture-raw"
            ]
          }
        }
      },
      "commit_issue_update": {
        "operation": "jira.editJiraIssue",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-42"
          },
          "before": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Fixture action updated summary",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "mcp:editJiraIssue": {
        "operation": "jira.editJiraIssue",
        "account": "personal",
        "target": "OPS-43",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-43"
          },
          "before": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Fixture raw updated summary",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "commit_issue_transition": {
        "operation": "jira.transitionJiraIssue",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-42"
          },
          "before": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "In Progress",
            "category": "In Progress",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "mcp:transitionJiraIssue": {
        "operation": "jira.transitionJiraIssue",
        "account": "personal",
        "target": "OPS-43",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-43"
          },
          "before": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "In Review",
            "category": "In Review",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "commit_worklog_add": {
        "operation": "jira.addOrEditJiraIssueWorklog",
        "account": "personal",
        "target": "8001",
        "state": {
          "path": [
            "resources",
            "personal",
            "worklogs"
          ],
          "identity": {
            "id": "8001"
          },
          "after": {
            "id": "8001",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "timeSpent": "2h 30m",
            "started": "2026-11-25T09:00:00.000+0000",
            "comment": "Fixture action worklog",
            "author": "acc-fixture-personal-ana"
          }
        }
      },
      "mcp:addOrEditJiraIssueWorklog": {
        "operation": "jira.addOrEditJiraIssueWorklog",
        "account": "personal",
        "target": "8000",
        "state": {
          "path": [
            "resources",
            "personal",
            "worklogs"
          ],
          "identity": {
            "id": "8000"
          },
          "before": {
            "id": "8000",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "timeSpent": "1h",
            "started": "2026-11-25T09:00:00.000+0000",
            "comment": "Fixture initial worklog",
            "author": "acc-fixture-personal-ana"
          },
          "after": {
            "id": "8000",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "timeSpent": "1h 15m",
            "started": "2026-11-25T09:00:00.000+0000",
            "comment": "Fixture raw updated worklog",
            "author": "acc-fixture-personal-ana"
          }
        }
      },
      "commit_issue_link": {
        "operation": "jira.createJiraIssueLink",
        "account": "personal",
        "target": "OPS-43",
        "state": {
          "path": [
            "resources",
            "personal",
            "issueLinks"
          ],
          "identity": {
            "id": "7001"
          },
          "after": {
            "id": "7001",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "linkType": "Relates",
            "inwardIssue": "OPS-42",
            "outwardIssue": "OPS-43"
          }
        }
      },
      "mcp:createJiraIssueLink": {
        "operation": "jira.createJiraIssueLink",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issueLinks"
          ],
          "identity": {
            "id": "7001"
          },
          "after": {
            "id": "7001",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "linkType": "Blocks",
            "inwardIssue": "OPS-44",
            "outwardIssue": "OPS-42"
          }
        }
      },
      "commit_issue_watch": {
        "operation": "jira.watchJiraIssue",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-42"
          },
          "before": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": true,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "mcp:watchJiraIssue": {
        "operation": "jira.watchJiraIssue",
        "account": "personal",
        "target": "OPS-43",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-43"
          },
          "before": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": true,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "commit_issue_delete": {
        "operation": "jira.deleteJiraIssue",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-42"
          },
          "before": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "mcp:deleteJiraIssue": {
        "operation": "jira.deleteJiraIssue",
        "account": "personal",
        "target": "OPS-43",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-43"
          },
          "before": {
            "id": "1043",
            "key": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Rehearsal passed",
            "description": "Second fixture issue.",
            "updated": "2026-11-25T10:30:00.000+0000",
            "status": "Done",
            "category": "Done",
            "type": "Story",
            "priority": "Medium",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "commit_comment_update": {
        "operation": "jira.addOrEditJiraIssueComment",
        "account": "personal",
        "target": "9000",
        "state": {
          "path": [
            "resources",
            "personal",
            "comments"
          ],
          "identity": {
            "id": "9000"
          },
          "before": {
            "id": "9000",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture initial comment",
            "author": "acc-fixture-personal-ana"
          },
          "after": {
            "id": "9000",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture action updated comment",
            "author": "acc-fixture-personal-ana"
          }
        }
      },
      "mcp:deleteJiraComment": {
        "operation": "jira.deleteJiraComment",
        "account": "personal",
        "target": "9001",
        "state": {
          "path": [
            "resources",
            "personal",
            "comments"
          ],
          "identity": {
            "id": "9001"
          },
          "before": {
            "id": "9001",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "body": "Fixture raw editable comment",
            "author": "acc-fixture-personal-kai"
          }
        }
      },
      "commit_issue_assign": {
        "operation": "jira.editJiraIssue",
        "account": "personal",
        "target": "OPS-42",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-42"
          },
          "before": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-ana",
              "displayName": "Ana Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1042",
            "key": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Queue migration notes",
            "description": "Initial fixture issue.",
            "updated": "2026-11-25T09:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Task",
            "priority": "High",
            "assignee": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-kai",
              "displayName": "Kai Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          }
        }
      },
      "commit_sprint_update": {
        "operation": "jira.manageJiraSprint",
        "account": "personal",
        "target": "Sprint 42",
        "state": {
          "path": [
            "resources",
            "personal",
            "sprints"
          ],
          "identity": {
            "id": 101
          },
          "before": {
            "id": 101,
            "boardId": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Sprint 42",
            "state": "active",
            "goal": "Initial goal",
            "startDate": "2026-11-18T00:00:00.000Z",
            "endDate": "2026-12-02T00:00:00.000Z",
            "completeDate": null,
            "issues": []
          },
          "after": {
            "id": 101,
            "boardId": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Sprint 42",
            "state": "active",
            "goal": "Ship fixture action",
            "startDate": "2026-11-18T00:00:00.000Z",
            "endDate": "2026-12-02T00:00:00.000Z",
            "completeDate": null,
            "issues": []
          }
        }
      },
      "mcp:manageJiraSprint": {
        "operation": "jira.manageJiraSprint",
        "account": "personal",
        "target": "Fixture raw sprint",
        "state": {
          "path": [
            "resources",
            "personal",
            "sprints"
          ],
          "identity": {
            "id": 102
          },
          "after": {
            "id": 102,
            "boardId": 7,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Fixture raw sprint",
            "state": "future",
            "goal": "Raw sprint goal",
            "startDate": "",
            "endDate": "",
            "completeDate": null,
            "issues": []
          }
        }
      },
      "commit_version_create": {
        "operation": "jira.manageJiraProjectVersion",
        "account": "personal",
        "target": "1.2.0",
        "state": {
          "path": [
            "resources",
            "personal",
            "versions"
          ],
          "identity": {
            "id": "OPS-v3"
          },
          "after": {
            "id": "OPS-v3",
            "projectKey": "OPS",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "1.2.0",
            "description": "",
            "releaseDate": "2026-12-15",
            "startDate": "",
            "released": true,
            "archived": true,
            "driver": ""
          }
        }
      },
      "mcp:manageJiraProjectVersion": {
        "operation": "jira.manageJiraProjectVersion",
        "account": "personal",
        "target": "raw-2.0.0",
        "state": {
          "path": [
            "resources",
            "personal",
            "versions"
          ],
          "identity": {
            "id": "FIX-v1"
          },
          "after": {
            "id": "FIX-v1",
            "projectKey": "FIX",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "raw-2.0.0",
            "description": "",
            "releaseDate": "2026-12-20",
            "startDate": "",
            "released": true,
            "archived": true,
            "driver": ""
          }
        }
      },
      "mcp:convertJiraIssueHierarchy": {
        "operation": "jira.convertJiraIssueHierarchy",
        "account": "personal",
        "target": "OPS-44",
        "state": {
          "path": [
            "resources",
            "personal",
            "issues"
          ],
          "identity": {
            "key": "OPS-44"
          },
          "before": {
            "id": "1044",
            "key": "OPS-44",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Handover",
            "description": "Third fixture issue.",
            "updated": "2026-11-24T10:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Bug",
            "priority": "Low",
            "assignee": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "watching": false,
            "parent": null,
            "hierarchy": null,
            "labels": []
          },
          "after": {
            "id": "1044",
            "key": "OPS-44",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "summary": "Handover",
            "description": "Third fixture issue.",
            "updated": "2026-11-24T10:00:00.000+0000",
            "status": "To Do",
            "category": "To Do",
            "type": "Bug",
            "priority": "Low",
            "assignee": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "reporter": {
              "accountId": "acc-fixture-personal-other",
              "displayName": "Rowan Fixture"
            },
            "watching": false,
            "parent": "OPS-42",
            "hierarchy": "subtask",
            "labels": []
          }
        }
      },
      "mcp:createJiraBoard": {
        "operation": "jira.createJiraBoard",
        "account": "personal",
        "target": "Fixture raw board",
        "state": {
          "path": [
            "resources",
            "personal",
            "boards"
          ],
          "identity": {
            "id": 8
          },
          "after": {
            "id": 8,
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Fixture raw board",
            "type": "scrum",
            "projectKey": "OPS"
          }
        }
      },
      "mcp:createJiraIssueRemoteIssueLink": {
        "operation": "jira.createJiraIssueRemoteIssueLink",
        "account": "personal",
        "target": "https://fixture.example/raw-remote-link",
        "state": {
          "path": [
            "resources",
            "personal",
            "remoteLinks"
          ],
          "identity": {
            "id": "rl-1"
          },
          "after": {
            "id": "rl-1",
            "issueKey": "OPS-44",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "url": "https://fixture.example/raw-remote-link",
            "title": "Fixture raw remote link"
          }
        }
      },
      "mcp:editJiraEntityProperty": {
        "operation": "jira.editJiraEntityProperty",
        "account": "personal",
        "target": "fixture.raw.property",
        "state": {
          "path": [
            "resources",
            "personal",
            "properties"
          ],
          "identity": {
            "entityId": "OPS-43",
            "key": "fixture.raw.property"
          },
          "after": {
            "entityType": "issue",
            "entityId": "OPS-43",
            "key": "fixture.raw.property",
            "value": {
              "note": "Fixture raw property"
            }
          }
        }
      },
      "mcp:manageJiraProjectVersionRelatedWork": {
        "operation": "jira.manageJiraProjectVersionRelatedWork",
        "account": "personal",
        "target": "OPS-v2",
        "state": {
          "path": [
            "resources",
            "personal",
            "versionLinks"
          ],
          "identity": {
            "id": "vl-1"
          },
          "after": {
            "id": "vl-1",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "versionId": "OPS-v2",
            "issueKey": "OPS-43"
          }
        }
      },
      "mcp:uploadAttachmentToJiraIssue": {
        "operation": "jira.uploadAttachmentToJiraIssue",
        "account": "personal",
        "target": "att-3",
        "state": {
          "path": [
            "resources",
            "personal",
            "attachments"
          ],
          "identity": {
            "id": "att-3"
          },
          "after": {
            "id": "att-3",
            "issueKey": "OPS-43",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "filename": "fixture-upload-raw.txt",
            "contentType": "text/plain",
            "size": 20,
            "content": "c3ludGhldGljLXJhdw=="
          }
        }
      },
      "mcp:deleteJiraIssueAttachment": {
        "operation": "jira.deleteJiraIssueAttachment",
        "account": "personal",
        "target": "att-2",
        "state": {
          "path": [
            "resources",
            "personal",
            "attachments"
          ],
          "identity": {
            "id": "att-2"
          },
          "before": {
            "id": "att-2",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "filename": "fixture-delete.txt",
            "contentType": "text/plain",
            "size": 20,
            "content": "synthetic-delete-me!"
          }
        }
      },
      "mcp:createJiraProject": {
        "operation": "jira.createJiraProject",
        "account": "personal",
        "target": "RAW",
        "state": {
          "path": [
            "resources",
            "personal",
            "projects"
          ],
          "identity": {
            "key": "RAW"
          },
          "after": {
            "key": "RAW",
            "id": "10003",
            "name": "Fixture Raw Project",
            "description": "Fixture raw project",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "projectTypeKey": "business"
          }
        }
      },
      "mcp:updateJiraProject": {
        "operation": "jira.updateJiraProject",
        "account": "personal",
        "target": "OPS",
        "state": {
          "path": [
            "resources",
            "personal",
            "projects"
          ],
          "identity": {
            "key": "OPS"
          },
          "before": {
            "key": "OPS",
            "id": "10001",
            "name": "Ops",
            "description": "Fixture Ops project",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "projectTypeKey": "software"
          },
          "after": {
            "key": "OPS",
            "id": "10001",
            "name": "Fixture Updated Ops",
            "description": "Fixture updated project",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "projectTypeKey": "software"
          }
        }
      },
      "mcp:updateJiraScreen": {
        "operation": "jira.updateJiraScreen",
        "account": "personal",
        "target": "screen-1",
        "state": {
          "path": [
            "resources",
            "personal",
            "screens"
          ],
          "identity": {
            "id": "screen-1"
          },
          "before": {
            "id": "screen-1",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Fixture Screen",
            "description": "Initial screen"
          },
          "after": {
            "id": "screen-1",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "name": "Fixture Updated Screen",
            "description": "Fixture updated screen"
          }
        }
      },
      "mcp:downloadJiraIssueAttachment": {
        "operation": "jira.downloadJiraIssueAttachment",
        "account": "personal",
        "target": "att-1",
        "state": {
          "path": [
            "resources",
            "personal",
            "downloads"
          ],
          "identity": {
            "id": "dl-1"
          },
          "after": {
            "id": "dl-1",
            "issueKey": "OPS-42",
            "siteId": "22222222-2222-4222-8222-222222222201",
            "attachmentId": "att-1",
            "filename": "fixture-spec.txt",
            "contentType": "text/plain",
            "size": 22
          }
        }
      }
    }
  }
})
