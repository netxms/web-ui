---
worth: yes
where: src/components/properties/sections/CommunicationSection.vue, src/views/objects/subviews/PropertiesView.vue
added: 2026-12-05
---
# Remove the "Force encryption" check box: the server drops agent.forceEncryption

netxms/netxms#4227 removes the node flag `NF_FORCE_ENCRYPTION` on master. The flag never had an effect on agent
connections. After the change, `GET /v1/objects/{id}` no longer returns `agent.forceEncryption`, and
`PATCH /v1/objects/{id}/agent` ignores the key (HTTP 200, no flag change). The check box in
`CommunicationSection.vue` then always shows unchecked and saves nothing.

Fix: once the server change is on master, remove the check box and remove `'forceEncryption'` from the agent
PATCH keys in `PropertiesView.vue`. "Agent connections through tunnel only" stays.
