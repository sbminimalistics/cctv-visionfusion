import unittest
from unittest.mock import MagicMock

from proto import downloads_pb2, detections_pb2
from processor import StreamProcessor


class TestDetectionWorker(unittest.TestCase):

    def setUp(self):
        # __new__ creates instance without running __init__
        self.worker = StreamProcessor.__new__(StreamProcessor)

        # mock the attributes used on `self`
        self.worker.move_to_prefix = "processed/"
        self.worker.seaweed = MagicMock()
        self.worker.detector = MagicMock(model_name="yolo")
        self.worker.rmq_client = MagicMock()

    def test_handle_results_with_detections(self):
        event = downloads_pb2.DownloadCompleteEvent(event_uuid="evt-123")
        detections = [
            {
                "class_id": 0,
                "class_name": "person",
                "confidence": 0.95,
                "box": [10.2, 20.8, 100.0, 200.0],
            }
        ]

        self.worker._handle_results(
            event=event,
            detections=detections,
            seaweed_object_key="/incoming/2026/frame.jpg",
            img_width=1920,
            img_height=1080,
        )

        # verify Seaweed move_file call
        self.worker.seaweed.move_file.assert_called_once_with(
            "/incoming/2026/frame.jpg",
            "processed/2026/frame.jpg",
        )

        # verify RabbitMQ publish call and deserialize the protobuf payload
        self.worker.rmq_client.publish.assert_called_once()
        _, kwargs = self.worker.rmq_client.publish.call_args

        self.assertEqual(kwargs["exchange"], "detections.completed")
        self.assertEqual(
            kwargs["routing_key"], "backend.detections.completed"
        )

        published_event = detections_pb2.DetectionCompletedEvent()
        published_event.ParseFromString(kwargs["body"])

        self.assertEqual(published_event.event_uuid, "evt-123")
        self.assertEqual(published_event.model_name, "yolo")
        self.assertEqual(
            published_event.frame.seaweed_object_key,
            "processed/2026/frame.jpg",
        )
        self.assertEqual(len(published_event.detections), 1)
        self.assertEqual(published_event.detections[0].class_name, "person")
        self.assertEqual(published_event.detections[0].box.x_left, 10)

    def test_handle_results_no_detections(self):
        event = downloads_pb2.DownloadCompleteEvent(event_uuid="evt-456")

        self.worker._handle_results(
            event=event,
            detections=[],
            seaweed_object_key="incoming/frame.jpg",
            img_width=640,
            img_height=480,
        )

        # verify empty detections route to the `no_detections/` subprefix
        self.worker.seaweed.move_file.assert_called_once_with(
            "incoming/frame.jpg",
            "processed/no_detections/frame.jpg",
        )
