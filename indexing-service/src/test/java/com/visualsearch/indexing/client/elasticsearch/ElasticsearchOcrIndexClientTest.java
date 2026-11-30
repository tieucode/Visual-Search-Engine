package com.visualsearch.indexing.client.elasticsearch;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.visualsearch.indexing.config.IndexingProperties;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ElasticsearchOcrIndexClientTest {
    private static final String BASE_URL = "http://elasticsearch:9200";

    private final IndexingProperties properties = new IndexingProperties();
    private final String indexUrl = BASE_URL + "/" + properties.getElasticsearch().getOcrIndex();
    private final RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final ElasticsearchOcrIndexClient client =
            new ElasticsearchOcrIndexClient(builder.build(), properties, new ObjectMapper());

    @Test
    void writesDocumentWhenAnotherWorkerCreatesTheIndexFirst() {
        UUID id = UUID.randomUUID();
        expectCreateFailure("resource_already_exists_exception");
        server.expect(requestTo(indexUrl + "/_doc/" + id + "?version=7&version_type=external"))
                .andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess());

        client.markDeleted(id, 7);

        server.verify();
    }

    @Test
    void propagatesAnUnrelatedIndexCreationError() {
        expectCreateFailure("illegal_argument_exception");

        assertThrows(HttpClientErrorException.BadRequest.class, () -> client.markDeleted(UUID.randomUUID(), 7));

        server.verify();
    }

    private void expectCreateFailure(String errorType) {
        server.expect(requestTo(indexUrl))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(requestTo(indexUrl))
                .andExpect(method(HttpMethod.PUT))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"type\":\"%s\"}}".formatted(errorType)));
    }
}
