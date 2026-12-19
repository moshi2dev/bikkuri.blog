<script setup lang="ts">
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Popover from "primevue/popover";
import { useTemplateRef } from "vue";
import { loadRecipients } from "../lib/recipientHistory";

defineProps<{ error?: string; disabled?: boolean }>();
const recipient = defineModel<string>({ required: true });
const recipients = loadRecipients();
const history = useTemplateRef<InstanceType<typeof Popover>>("history");
</script>

<template>
  <div class="recipient-field">
    <div class="recipient-label">
      <label for="tip-recipient">びっくりバンの送金先（任意）</label>
      <Button
        v-if="recipients.length"
        type="button"
        label="履歴から選ぶ"
        :disabled="disabled"
        text
        size="small"
        @click="history?.toggle($event)"
      />
    </div>
    <Popover ref="history" aria-label="送金先の履歴">
      <div class="recipient-history">
        <Button
          v-for="address in recipients"
          :key="address"
          type="button"
          :disabled="disabled"
          text
          size="small"
          @click="
            recipient = address;
            history?.hide();
          "
        >
          <code>{{ address }}</code>
        </Button>
      </div>
    </Popover>
    <InputText
      id="tip-recipient"
      v-model="recipient"
      placeholder="0x…"
      autocomplete="off"
      spellcheck="false"
      aria-describedby="recipient-hint"
      :invalid="!!error"
      :disabled="disabled"
      fluid
    />
    <small v-if="error" id="recipient-hint" role="alert">{{ error }}</small>
    <small v-else id="recipient-hint">
      入力したアドレスは記事と一緒に公開されます。空欄にすると投げ銭を受け取れません。
    </small>
  </div>
</template>

<style scoped>
.recipient-field {
  display: grid;
  gap: 0.35rem;
  font-size: 0.9rem;
}
.recipient-field small {
  color: var(--p-text-muted-color);
}
.recipient-field [role="alert"] {
  color: var(--p-red-700);
}
.recipient-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}
.recipient-history {
  display: grid;
  max-width: calc(100vw - 4rem);
  max-height: 40vh;
  overflow: auto;
  overflow-wrap: anywhere;
}
</style>
