<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "primevue";
import GenericDataView from "../shared/views/GenericDataView.vue";
import NewsRepliesDialog from "./components/NewsRepliesDialog.vue";
import { NewsServices } from "./news.services";
import { formatNewsAudience } from "../../interfaces/news/news.interface";

const route = useRoute();
const router = useRouter();
const dataView = ref<InstanceType<typeof GenericDataView> | null>(null);

/** El SMS de aviso abre /news?replies=<id>. */
const openId = ref<string | null>(typeof route.query.replies === "string" ? route.query.replies : null);
const openTitle = ref<string | undefined>();
const openReplies = (id: string, title: string) => {
    openTitle.value = title;
    openId.value = String(id);
};
const closeReplies = () => {
    openId.value = null;
    openTitle.value = undefined;
    if (route.query.replies) router.replace({ query: {} });
    dataView.value?.reload();
};

const fetchNews = async (page: number, rows: number) => {
    return await NewsServices.getNews(page, rows);
};

const deleteNews = async (id: string) => {
    return await NewsServices.deleteNews(id);
};

const searchNews = async (searchWord: any, page: number, rows: number) => {
    return await NewsServices.searchNews(searchWord, page, rows)
};

const formatDate = (value: string | null) => value ? new Date(value).toLocaleString() : '-';
</script>

<template>
    <GenericDataView ref="dataView" view-title="News" create-new-route="news-create" route-base="news" :headers="[
        { field: 'title', name: 'Title' },
        { field: 'isPublished', name: 'Published', format: (value) => value ? 'Sí' : 'No' },
        { field: 'publishedAt', name: 'Published at', format: (value) => formatDate(value) },
        { field: 'audienceRoles', name: 'Audience', format: (value, row) => formatNewsAudience(value, row?.audienceUsers) },
        { field: 'imageUrl', name: 'Image', format: (value) => value ? 'Sí' : 'No' },
        { field: 'repliesCount', name: 'Respuestas', slotName: 'replies' },
    ]" :fetch-data="fetchNews" :delete-data="deleteNews" :search-data="searchNews">
        <template #replies="{ row }">
            <Button v-if="row.repliesCount" size="small" :severity="row.repliesUnread ? 'danger' : 'secondary'" outlined icon="pi pi-comments"
                :label="row.repliesUnread ? `${row.repliesCount} (${row.repliesUnread} nuevas)` : String(row.repliesCount)"
                @click.stop="openReplies(row.id, row.title)" />
            <span v-else class="text-gray-400">—</span>
        </template>
    </GenericDataView>
    <NewsRepliesDialog :news-id="openId" :title="openTitle" @close="closeReplies" />
</template>
