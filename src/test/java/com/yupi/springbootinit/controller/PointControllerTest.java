package com.yupi.springbootinit.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.yupi.springbootinit.exception.GlobalExceptionHandler;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.point.PointOverviewVO;
import com.yupi.springbootinit.service.PointService;
import com.yupi.springbootinit.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class PointControllerTest {

    private MockMvc mockMvc;

    private PointService pointService;

    private UserService userService;

    @BeforeEach
    void setUp() {
        PointController controller = new PointController();
        pointService = mock(PointService.class);
        userService = mock(UserService.class);
        ReflectionTestUtils.setField(controller, "pointService", pointService);
        ReflectionTestUtils.setField(controller, "userService", userService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void retiredCheckInEndpointsShouldReturnNotFound() throws Exception {
        mockMvc.perform(get("/point/check-in/status"))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/point/check-in"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/point/admin/check-in-config"))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/point/admin/check-in-config/update")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rewardPoints\":20,\"status\":0}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void pointOverviewAndAdminAdjustShouldRemainAvailable() throws Exception {
        User user = new User();
        user.setId(1L);
        PointOverviewVO overview = new PointOverviewVO();
        overview.setPointBalance(120);
        when(userService.getLoginUser(any())).thenReturn(user);
        when(pointService.getPointOverview(user)).thenReturn(overview);
        when(pointService.adminAdjustPoints(any(), any())).thenReturn(220);

        mockMvc.perform(get("/point/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.pointBalance").value(120));

        mockMvc.perform(post("/point/admin/adjust")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":1,\"operation\":\"grant\",\"amount\":100,\"description\":\"补发\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data").value(220));
    }
}
