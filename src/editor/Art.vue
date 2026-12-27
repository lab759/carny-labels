<script setup>
import { icons, height } from './labels';
import Border from './Border.vue';
defineProps(['doc', 'w', 'h', 'hide']);
</script>
<template>
  <svg xmlns="http://www.w3.org/2000/svg" :viewBox="`0 0 ${w} ${h}`">
    <Border :w :h :id="doc.border" :split="doc.perHalf ? undefined : doc.split" />
    <g
      v-for="(o, i) of doc.items"
      :key="i"
      :visibility="i === hide ? 'hidden' : null"
      :transform="`translate(${o.x} ${o.y}) rotate(${o.angle})`"
    >
      <component
        v-if="o.icon"
        :is="icons[o.icon]"
        :x="-o.size / 2"
        :y="-o.size / 2"
        :size="o.size"
        color="black"
        :stroke-width="1.7"
      />
      <image
        v-else-if="o.src"
        :href="o.src"
        :x="-o.size / 2"
        :y="-height(o) / 2"
        :width="o.size"
        :height="height(o)"
      />
      <ellipse v-else-if="o.shape === 'circle'" :rx="o.size / 2" :ry="height(o) / 2" />
      <rect
        v-else-if="o.shape"
        :x="-o.size / 2"
        :y="-height(o) / 2"
        :width="o.size"
        :height="height(o)"
      />
      <text
        v-else
        text-anchor="middle"
        :y="o.size * 0.31"
        :font-family="o.font"
        :font-weight="o.bold ? 700 : 400"
        :font-size="o.size"
        fill="black"
        xml:space="preserve"
      >
        {{ o.text }}
      </text>
    </g>
  </svg>
</template>
