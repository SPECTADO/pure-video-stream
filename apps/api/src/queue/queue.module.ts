import { Global, Module } from "@nestjs/common";
import { QueueProducerService } from "./queue-producer.service";
import { TranscodeEventsService } from "./transcode-events.service";

@Global()
@Module({
  providers: [QueueProducerService, TranscodeEventsService],
  exports: [QueueProducerService],
})
export class QueueModule {}
